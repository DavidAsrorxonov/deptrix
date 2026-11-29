# Deptrix - Developer Snippet & Dependency Explorer

**Architecture and implementation specification**  
Revision 2.0 · 29 November 2026 · MVP baseline

> This document supersedes the original `Developer Snippet & Dependency Explorer Architecture.markdown`. It retains its GraphQL learning objectives and graph invariants, incorporates the agreed technology and product decisions, and defines the additional implementation details needed for a publicly deployed, multi-user application. It is a design specification, not a claim that the application has already been implemented or tested.

## 1. Product vision

Build a standalone developer workspace for storing, editing, organizing, retrieving and sharing reusable source-code snippets. Unlike a traditional snippet manager, the application models dependencies between snippets as a directed acyclic graph (DAG), letting developers navigate both required helpers and code that relies on them.

For example, `API Client` may depend on `Fetch Wrapper` and `Error Handler`, both of which may depend on `Result<T, E>`. A developer can inspect the relationships, open the connected source code, or share an explicitly public snippet with someone who does not have an account.

The product is also a practical GraphQL learning project: the API must demonstrate SDL, interfaces, unions, enums, input types, fragments, aliases, directives, variables, cursor pagination, request-scoped batching, typed client operations and authorization across nested fields. GraphQL is justified by the connected data model, not merely substituted for REST.

### 1.1 MVP scope

| Capability            | MVP behavior                                                                                                                |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Authentication        | Independent Better Auth accounts; email/password, verification, password reset, GitHub and Google OAuth, session management |
| Snippet management    | Create, read, edit, delete, copy; title, optional description and filename, language, source code, timestamps               |
| Input methods         | Type or paste code in Monaco; import a single UTF-8 source file through a browser file picker                               |
| Organization          | User-scoped reusable tags, search across title/description/code, filter by language/tag/visibility, sort and paginate       |
| Dependency management | Manually link and unlink snippets owned by the same user; reject cycles, self-links and dangling references                 |
| Graph explorer        | Interactive React Flow graph; incoming/outgoing edges, selection, expand/collapse, pan and zoom                             |
| Sharing               | Private by default; explicitly publish to a link accessible without login; revoke public access at any time                 |
| UI                    | Responsive developer workspace, dark/light themes, accessible list-based alternative to graph                               |
| Infrastructure        | One pnpm monorepo; web on Vercel, API on Railway, PostgreSQL on Neon                                                        |

### 1.2 Out of scope for MVP

Version history, automatic import/dependency detection, external package tracking, dependency-aware export, multi-file or repository import, GitHub Gist integration, public discovery feed, collections, organizations, teams, collaborative editing, VS Code/CLI integrations, AI features and code execution. The MVP keeps only the current version of each snippet. It never runs or compiles submitted code. There is no object storage service; source code is stored as text.

### 1.3 Decision record

| Decision                                                                          | Status / rationale                                                                   |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Standalone product, independent identity                                          | Agreed; no dependency on Ethevex Auth or branding                                    |
| pnpm native workspaces                                                            | Agreed; no Nx/Turborepo needed initially                                             |
| Next.js, Yoga, Apollo, Drizzle, Neon                                              | Agreed; typed client/server with SQL transactions                                    |
| Better Auth, Resend, OAuth                                                        | Agreed; real user isolation and account recovery                                     |
| Private default, public sharing in MVP                                            | Agreed; deliberate publication, read-only public access                              |
| Manual internal dependencies                                                      | Agreed; no parser or external dependency graph initially                             |
| Current version only                                                              | Agreed; no historical snapshots                                                      |
| Same-origin HTTP proxy, public projection, caps, locking, forward-only pagination | Specification defaults introduced in this revision; adjustable before implementation |
| One-day deadline                                                                  | Removed; expanded MVP requires staged development                                    |

## 2. Technology stack

| Layer             | Technology                                       | Responsibility                                              |
| ----------------- | ------------------------------------------------ | ----------------------------------------------------------- |
| Web               | Next.js App Router, React, TypeScript            | Routing, layouts, client workspace                          |
| UI                | Tailwind CSS v4, shadcn/ui, Lucide icons         | Accessible components and themes                            |
| Editor            | Monaco Editor (`@monaco-editor/react`)           | Client-only source editing, syntax highlighting             |
| Graph             | React Flow (`@xyflow/react`)                     | Directed graph visualization and interactions               |
| GraphQL client    | Apollo Client                                    | Operations, normalized cache, pagination                    |
| API               | Node.js LTS, TypeScript, GraphQL Yoga, `graphql` | Standalone HTTP server and GraphQL execution                |
| Schema            | SDL-first + GraphQL Code Generator               | Source of truth, typed resolvers and typed client documents |
| Domain validation | Zod                                              | Business-level validation beyond GraphQL coercion           |
| Data access       | Drizzle ORM, Drizzle Kit, `pg`                   | SQL schema, migrations, pooled connections, transactions    |
| Database          | Neon PostgreSQL                                  | Durable relational storage                                  |
| Batching          | DataLoader                                       | Per-request authorized lookup and relationship batching     |
| Auth              | Better Auth + Drizzle adapter                    | Sessions, credentials, OAuth, verification                  |
| Email             | Resend                                           | Verification and reset email delivery                       |
| Tooling           | pnpm, ESLint, Prettier, TypeScript, Vitest       | Workspaces, quality checks and tests                        |
| CI/CD             | GitHub Actions, Vercel, Railway                  | Validation and separate app deployments                     |

Pin a supported Node.js LTS and compatible pnpm version at initialization; record them in `engines`, `packageManager` and `.node-version`. Install compatible stable library versions together and commit the resulting `pnpm-lock.yaml`. No exact package versions are asserted by this specification. Verify peer dependencies and framework integration before locking the baseline.

## 3. System architecture

```mermaid
flowchart TD
    B[Browser] -->|HTTPS, first-party session cookie| W[Next.js web / Vercel]
    W -->|Forward auth and GraphQL HTTP requests| A[Node HTTP API / Railway]
    A --> AU[Better Auth / api/auth/*]
    A --> G[GraphQL Yoga / graphql]
    G --> C[Session context and request DataLoaders]
    C --> D[Resolvers and domain services]
    AU --> P[Drizzle + pg pool]
    D --> P
    P --> N[(Neon PostgreSQL)]
    AU --> R[Resend]
    AU --> O[GitHub and Google OAuth]
```

- The web app and API share source packages, but build and deploy separately. The web server is not the GraphQL implementation and must not import the database or auth server.
- Browser calls use `/graphql` and `/api/auth/*` on the frontend's origin. Next.js forwards these paths to the separately deployed Railway API. This same-origin proxy is a design default to avoid third-party-cookie failures on unrelated Vercel/Railway domains. Direct same-site subdomain access is a possible later alternative.
- The API has explicit HTTP routing: `/api/auth/*` to Better Auth, `/graphql` to Yoga, `/healthz` and `/readyz` to health handlers; unmatched paths return 404. A Node HTTP adapter mounts the auth and Yoga handlers without consuming their request bodies first.
- All domain data reads and writes pass through GraphQL. Auth uses Better Auth's own HTTP endpoints. Only the API and controlled migration jobs access Neon.
- Private workspace data is initially client-fetched after session resolution. Next.js server rendering of the public page is optional, must use uncached authorized public requests, and must not serialize private data.

### 3.1 Architectural boundaries

| Component       | Responsibility                                                  | Must not do                                          |
| --------------- | --------------------------------------------------------------- | ---------------------------------------------------- |
| Web UI          | Forms, navigation, editor, graph layout, local draft state      | Enforce security solely through UI or connect to SQL |
| Apollo client   | Typed operations, cache, fetch and refetch policies             | Treat cached data as authorization proof             |
| GraphQL schema  | Public contract and type/nullability rules                      | Contain SQL or domain logic                          |
| Resolvers       | Extract validated arguments, call services/loaders, map results | Duplicate business rules or bypass authorization     |
| Domain services | Ownership, validation, transactions, graph invariants           | Depend on browser components                         |
| Repositories    | Parameterized SQL and scoped retrieval                          | Provide unrestricted private data to resolvers       |
| Database        | Integrity, uniqueness, referential cleanup                      | Execute submitted code                               |

## 4. Monorepo and local development

```text
snippet-explorer/
├── apps/
│   ├── web/
│   │   ├── src/app/
│   │   │   ├── (auth)/
│   │   │   ├── (workspace)/library/
│   │   │   ├── s/[shareId]/
│   │   │   └── ...
│   │   ├── src/components/ui/
│   │   ├── src/features/{auth,snippets,tags,graph,sharing}/
│   │   ├── src/graphql/{documents,generated}/
│   │   ├── src/lib/{apollo,auth-client}/
│   │   ├── next.config.ts
│   │   └── package.json
│   └── api/
│       ├── src/server.ts
│       ├── src/env.ts
│       ├── src/auth/{config,mail,session}.ts
│       ├── src/http/{proxy-guard,health,router}.ts
│       ├── src/graphql/{context,loaders,resolvers,scalars,generated}/
│       ├── src/modules/{snippets,tags,dependencies,sharing}/
│       ├── src/lib/{cursor,errors,logger,validation}/
│       ├── tests/
│       └── package.json
├── packages/
│   ├── database/
│   │   ├── src/{client,schema,index}.ts
│   │   ├── drizzle/
│   │   ├── drizzle.config.ts
│   │   └── package.json
│   ├── graphql/
│   │   ├── schema.graphql
│   │   └── package.json
│   └── config/
│       ├── typescript/
│       ├── eslint/
│       └── package.json
├── .github/workflows/ci.yml
├── .node-version
├── .env.example
├── .gitignore
├── package.json
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── codegen.ts
├── README.md
└── ARCHITECTURE.md
```

Brace groups above are shorthand for multiple directories/files. Use package names `@snippet/web`, `@snippet/api`, `@snippet/database`, `@snippet/graphql`, `@snippet/config` until branding is chosen. The schema package contains portable SDL; generate server types in API and client typed documents in web to prevent accidental server imports in the browser. The database package is server-only. Use `workspace:*` dependencies and declare every dependency in the consuming package.

### 4.1 Setup

On macOS, install pnpm without removing npm:

```bash
brew install pnpm
pnpm --version
node --version
```

If Homebrew is not installed, use a supported installation method in the official pnpm documentation. Existing npm projects continue using their original lockfiles. Do not run npm install inside this new workspace.

```yaml
# pnpm-workspace.yaml
packages:
  - "apps/*"
  - "packages/*"
```

Root script contract (configure actual app/package scripts to match):

| Command                                    | Purpose                                            |
| ------------------------------------------ | -------------------------------------------------- |
| `pnpm install`                             | Install workspace dependencies                     |
| `pnpm dev`                                 | Run codegen once, then run web and API in parallel |
| `pnpm --filter @snippet/web dev`           | Start Next.js on port 3000                         |
| `pnpm --filter @snippet/api dev`           | Start API on port 4000                             |
| `pnpm codegen`                             | Generate both GraphQL type targets                 |
| `pnpm lint`, `pnpm typecheck`, `pnpm test` | Run corresponding workspace checks                 |
| `pnpm build`                               | Build packages in dependency order                 |
| `pnpm db:generate`, `pnpm db:migrate`      | Generate reviewed migration SQL and apply it       |
| `pnpm db:seed`                             | Seed development only, with synthetic data         |

Local web: `http://localhost:3000`. API: `http://localhost:4000/graphql`. Use the frontend proxy even locally for auth consistency; GraphiQL may be accessible directly during development. Create a separate Neon development branch and never seed production. Pin `localhost` consistently (do not mix with `127.0.0.1`).

## 5. Authentication and authorization

### 5.1 Better Auth integration

Better Auth runs inside `apps/api` using the PostgreSQL Drizzle adapter. Generate the auth table schema from the exact installed Better Auth version and enabled plugins; review it and apply via the same Drizzle migration pipeline as application tables. Do not run a competing independent auth migration process. The canonical auth user ID type must match all application foreign keys (text is assumed here).

Enable email/password with required email verification, reset email delivery via Resend, GitHub and Google providers, sign-out, session listing and revocation. Use library-managed password hashing, session tokens and OAuth state/PKCE where supported; do not design custom credential storage or JWTs. OAuth account linking must use Better Auth's verified-provider policy and never link accounts solely on an unverified matching email. Test provider callbacks and duplicate-email cases. Authentication errors shown to users must avoid account enumeration where supported.

Use a fixed canonical public web origin for `BETTER_AUTH_URL` and explicit trusted origins, rather than deriving origin from arbitrary forwarded headers. Register OAuth callback URLs at `<WEB_ORIGIN>/api/auth/callback/github` and `/google`. Use HTTPS in production, HttpOnly host-only session cookies, Secure in production, SameSite=Lax, and no browser token storage. Use credentialed same-origin requests with the Better Auth client and Apollo. Initial session policy: seven-day lifetime, refresh/update at most daily; disable session cookie caching initially so server checks reflect revocation. Verify configuration names against installed version.

### 5.2 Proxy requirements

The Vercel Next.js proxy must preserve request methods, query strings, bodies, content types, Cookie, all Set-Cookie headers (including OAuth state and session cookies), redirect status and Location. Implement a small server-side forwarding route if external rewrites cannot satisfy these requirements; test behavior on Vercel, not only localhost. Never follow OAuth redirects inside the proxy. Set `Cache-Control: no-store` on auth and GraphQL responses; do not cache any cookie-bearing response. Do not forward arbitrary client-supplied upstream URL, Host or forwarded identity headers. Forward only necessary headers, preserve the actual Origin for CSRF checks, and use a fixed internal destination.

Production API routes accept traffic from the trusted web proxy using a shared server-only proxy authentication secret (constant-time comparison, strip client-supplied copies before forwarding; rotate via deployment configuration). This does not replace per-user auth. Keep health endpoints independently reachable. Disable broad CORS; if direct development access is needed, allow only explicitly configured local origins. Reject state-changing cookie-authenticated GraphQL requests without the expected trusted Origin and JSON content type; reject GraphQL mutations via GET. Better Auth handles its own CSRF/OAuth checks; retain them. Apply a no-referrer policy on share pages.

### 5.3 Request context

```ts
// Conceptual context; generated resolver types reference the real implementation.
type Viewer = { id: string; emailVerified: boolean };
type Context = {
  requestId: string;
  viewer: Viewer | null;
  db: Database;
  loaders: RequestLoaders;
};
```

Resolve the session once per request with Better Auth's server session API and request headers. An invalid/expired session is anonymous; authenticated private operations require a verified account. Unexpected auth/database failures fail closed rather than treating errors as a valid session. Fresh DataLoaders are created after the viewer is known. Services receive the authenticated viewer from context, never from a client-supplied owner ID.

### 5.4 Access control matrix

| Resource/action               | Anonymous                   | Signed-in non-owner               | Owner                                       |
| ----------------------------- | --------------------------- | --------------------------------- | ------------------------------------------- |
| Own library and tags          | Deny                        | Only their own                    | Allow                                       |
| Private snippet by ID         | Deny                        | Not found                         | Allow                                       |
| Public snippet via share ID   | Read-only                   | Read-only                         | Read-only public projection                 |
| Edit/delete/publish/unpublish | Deny                        | Not found                         | Allow                                       |
| Link/unlink dependencies      | Deny                        | Not found                         | Allow only if both snippets owned by viewer |
| Owner graph                   | Deny                        | No access to another user's graph | Allow                                       |
| Public graph                  | Public-to-public edges only | Same public projection            | Same public projection                      |

All read paths, including `node`, relation resolvers, counts, aliases and loaders, enforce these rules. Return the same not-found behavior for nonexistent and unauthorized IDs; never reveal whether another user's private ID exists. Owners may preview their public view but that view remains restricted even when logged in. SQL queries include viewer/visibility predicates. Frontend route guards are UX only, never security boundaries.

## 6. Database design

### 6.1 Entity relationships

```mermaid
erDiagram
    USER ||--o{ SESSION : has
    USER ||--o{ ACCOUNT : has
    USER ||--o{ SNIPPET : owns
    USER ||--o{ TAG : owns
    SNIPPET ||--o{ SNIPPET_TAG : has
    TAG ||--o{ SNIPPET_TAG : labels
    SNIPPET ||--o{ SNIPPET_DEPENDENCY : source
    SNIPPET ||--o{ SNIPPET_DEPENDENCY : target
```

Auth tables: `user`, `session`, `account`, `verification` as generated by Better Auth (verification records need not be user-linked). Do not expose these tables via generic GraphQL nodes. The four application tables below are authoritative; never store a second `dependencyIds` array in snippets.

### 6.2 Application tables

Use UUID primary keys for snippets and tags, server-generated; timestamps are `timestamptz(3)` in UTC to preserve cursor precision through JavaScript dates. Database enums map directly to SDL values. Foreign-key names and exact Drizzle syntax will be generated during implementation.

**`snippets`**

| Column         | Type           | Constraints/default                    |
| -------------- | -------------- | -------------------------------------- |
| `id`           | uuid           | PK, generated                          |
| `owner_id`     | text           | NOT NULL, FK user.id ON DELETE CASCADE |
| `title`        | varchar(120)   | NOT NULL, non-blank after trim         |
| `description`  | text           | nullable, max 2,000 characters         |
| `filename`     | varchar(255)   | nullable, safe basename only           |
| `language`     | enum           | NOT NULL                               |
| `code`         | text           | NOT NULL, non-blank, max 64 KiB UTF-8  |
| `visibility`   | enum           | NOT NULL DEFAULT PRIVATE               |
| `share_id`     | uuid           | nullable, UNIQUE, random on publish    |
| `published_at` | timestamptz(3) | nullable                               |
| `created_at`   | timestamptz(3) | NOT NULL DEFAULT now()                 |
| `updated_at`   | timestamptz(3) | NOT NULL DEFAULT now()                 |

Constraints: `UNIQUE(owner_id, id)` enables composite FKs; check that PRIVATE implies null share ID/published timestamp and PUBLIC implies both non-null. Use DB checks for basic content length, trimmed nonempty strings and byte limits as feasible; Zod owns user-facing validation. Never trim the actual source text on persistence; test whitespace-only content with validation only.

**`tags`**

| Column                     | Type           | Constraints/default                        |
| -------------------------- | -------------- | ------------------------------------------ |
| `id`                       | uuid           | PK                                         |
| `owner_id`                 | text           | NOT NULL, FK user.id ON DELETE CASCADE     |
| `name`                     | varchar(40)    | NOT NULL, canonical trimmed lowercase form |
| `created_at`, `updated_at` | timestamptz(3) | NOT NULL                                   |

Unique `(owner_id, name)` and `(owner_id, id)`. Normalize with one documented implementation (trim + Unicode NFC + lowercase, then trim/check length). Equivalent labels map to one tag. A tag is private metadata in MVP. `snippetCount` is derived from authorized associations; never store a mutable denormalized counter. Retain unused tags until explicitly removed. No cross-user tag reuse.

**`snippet_tags`**

| Column       | Type           | Constraints |
| ------------ | -------------- | ----------- |
| `owner_id`   | text           | NOT NULL    |
| `snippet_id` | uuid           | NOT NULL    |
| `tag_id`     | uuid           | NOT NULL    |
| `created_at` | timestamptz(3) | NOT NULL    |

PK `(snippet_id, tag_id)`; composite FK `(owner_id, snippet_id)` → `snippets(owner_id,id)` and `(owner_id, tag_id)` → `tags(owner_id,id)`, both ON DELETE CASCADE. This prohibits mismatched ownership even if a service has a bug.

**`snippet_dependencies`**

| Column          | Type           | Constraints                 |
| --------------- | -------------- | --------------------------- |
| `owner_id`      | text           | NOT NULL                    |
| `snippet_id`    | uuid           | NOT NULL, dependent/source  |
| `depends_on_id` | uuid           | NOT NULL, dependency/target |
| `created_at`    | timestamptz(3) | NOT NULL                    |

PK `(snippet_id, depends_on_id)`; check `snippet_id <> depends_on_id`; composite owner-scoped FKs to both snippet endpoints, ON DELETE CASCADE. An edge `A → B` means A requires B. Incoming edges are `dependents`, outgoing edges are `dependencies`. PostgreSQL foreign keys enforce same-owner edges, not acyclicity; the transactional domain service enforces the latter.

### 6.3 Indexes and search

| Table                | Index / purpose                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------------------- |
| snippets             | `(owner_id, created_at, id)`, `(owner_id, updated_at, id)` — stable sort                           |
| snippets             | `(owner_id, (lower(title) COLLATE "C"), id)` — normalized deterministic title sort                 |
| snippets             | `(owner_id, language)`, `(owner_id, visibility)` — filters                                         |
| snippets             | UNIQUE `(share_id)` — public lookup                                                                |
| tags                 | UNIQUE `(owner_id, name)` — tag upsert/filter                                                      |
| snippet_tags         | `(owner_id, tag_id, snippet_id)` — reverse tag lookup                                              |
| snippet_dependencies | `(owner_id, snippet_id, depends_on_id)`, `(owner_id, depends_on_id, snippet_id)` — both directions |

Review generated indexes to avoid redundant ones already provided by PK/unique constraints. MVP search uses parameterized case-insensitive literal substring matching against title, description and code (`ILIKE` with escaped `%`, `_` and escape character). Apply owner filter before materialization. Empty search means no filter. Tag filter is one exact canonical tag name. Add `pg_trgm`/GIN only after benchmarking; large-code trigram indexes have write/storage costs. Measure with EXPLAIN ANALYZE on representative seeded data. Do not pretend substring search is full-text ranking.

### 6.4 Transactions and Neon

Use Drizzle's `node-postgres` integration with one bounded `pg.Pool` per API process, never per request. `DATABASE_URL` is the Neon pooled connection string; `DATABASE_URL_UNPOOLED` is used by controlled migration jobs. Keep TLS enabled according to Neon connection requirements. Initial pool max 5 per replica, adjustable against the database plan and load. Set connection/query timeouts and handle shutdown by draining HTTP requests and closing the pool.

Create/update snippet and tag association changes atomically. Tag creation uses conflict-safe insert/upsert and fetch. Use database cascades for snippet deletion; update surviving affected snippets' timestamps if their outgoing dependency set changed. `updated_at` changes when source metadata, code, tags, visibility or outgoing edge set changes, not merely when another snippet is read or linked to it. All app graph mutations follow the same per-owner serialization rule in §9.

Migrations: generate SQL, review, apply once with direct connection before incompatible application rollout. Use additive/expand-contract migrations for deployed systems; never run `drizzle-kit push` against production or migrate simultaneously in every API replica. Neon branches support isolated development/testing; backups/restore and retention depend on the selected plan and must be checked before launch.

## 7. GraphQL API specification

The following SDL is the complete proposed MVP application contract. Auth operations remain Better Auth HTTP endpoints, not GraphQL mutations. `Node` is an owner-only interface; the public projection intentionally does not implement it. This is a custom Relay-style connection contract, not a claim of full Relay Global Object Identification or backward pagination compatibility.

```graphql
scalar DateTime

interface Node {
  id: ID!
  createdAt: DateTime!
  updatedAt: DateTime!
}

enum SnippetLanguage {
  TYPESCRIPT
  JAVASCRIPT
  PYTHON
  SQL
  RUST
  GO
  BASH
  JAVA
  C
  CPP
  CSHARP
  SWIFT
  HTML
  CSS
  JSON
  YAML
  MARKDOWN
  PLAINTEXT
}

enum SnippetVisibility {
  PRIVATE
  PUBLIC
}
enum SortField {
  CREATED_AT
  UPDATED_AT
  TITLE
}
enum SortDirection {
  ASC
  DESC
}

enum ValidationErrorCode {
  INVALID_INPUT
  NOT_FOUND
  CIRCULAR_DEPENDENCY
  SELF_DEPENDENCY
  LIMIT_EXCEEDED
  CONFLICT
}

type ValidationError {
  field: String
  message: String!
  code: ValidationErrorCode!
}

type Viewer {
  id: ID!
  name: String!
  email: String!
  emailVerified: Boolean!
  image: String
}

type Snippet implements Node {
  id: ID!
  title: String!
  description: String
  filename: String
  language: SnippetLanguage!
  code: String!
  visibility: SnippetVisibility!
  shareId: ID
  publishedAt: DateTime
  tags: [Tag!]!
  dependencies: [Snippet!]!
  dependents: [Snippet!]!
  createdAt: DateTime!
  updatedAt: DateTime!
}

type Tag implements Node {
  id: ID!
  name: String!
  snippetCount: Int!
  createdAt: DateTime!
  updatedAt: DateTime!
}

"""
A public-only view; never contains owner IDs or private metadata.
"""
type PublicSnippet {
  id: ID!
  title: String!
  description: String
  filename: String
  language: SnippetLanguage!
  code: String!
  publishedAt: DateTime!
  updatedAt: DateTime!
  dependencies: [PublicSnippet!]!
  dependents: [PublicSnippet!]!
}

input SnippetFilterInput {
  language: SnippetLanguage
  tagName: String
  search: String
  visibility: SnippetVisibility
}

input SnippetSortInput {
  field: SortField! = UPDATED_AT
  direction: SortDirection! = DESC
}

input CreateSnippetInput {
  title: String!
  description: String
  filename: String
  language: SnippetLanguage!
  code: String!
  tags: [String!]! = []
}

input UpdateSnippetInput {
  title: String
  description: String
  filename: String
  language: SnippetLanguage
  code: String
  expectedUpdatedAt: DateTime
}

type PageInfo {
  startCursor: String
  endCursor: String
  hasNextPage: Boolean!
  hasPreviousPage: Boolean!
}

type SnippetEdge {
  cursor: String!
  node: Snippet!
}

type SnippetConnection {
  edges: [SnippetEdge!]!
  pageInfo: PageInfo!
  totalCount: Int!
}

type TagEdge {
  cursor: String!
  node: Tag!
}

type TagConnection {
  edges: [TagEdge!]!
  pageInfo: PageInfo!
  totalCount: Int!
}

union CreateSnippetResult = Snippet | ValidationError
union UpdateSnippetResult = Snippet | ValidationError
union SetSnippetTagsResult = Snippet | ValidationError
union LinkDependencyResult = Snippet | ValidationError
union UnlinkDependencyResult = Snippet | ValidationError
union SetSnippetVisibilityResult = Snippet | ValidationError
union RenameTagResult = Tag | ValidationError

type Query {
  viewer: Viewer
  node(id: ID!): Node
  snippet(id: ID!): Snippet
  snippets(
    filter: SnippetFilterInput
    sort: SnippetSortInput! = { field: UPDATED_AT, direction: DESC }
    first: Int! = 20
    after: String
  ): SnippetConnection!
  tags(search: String, first: Int! = 20, after: String): TagConnection!
  publicSnippet(shareId: ID!): PublicSnippet
}

type Mutation {
  createSnippet(input: CreateSnippetInput!): CreateSnippetResult!
  updateSnippet(id: ID!, input: UpdateSnippetInput!): UpdateSnippetResult!
  deleteSnippet(id: ID!): Boolean!
  setSnippetTags(snippetId: ID!, tags: [String!]!): SetSnippetTagsResult!
  renameTag(id: ID!, name: String!): RenameTagResult!
  deleteTag(id: ID!): Boolean!
  linkDependency(snippetId: ID!, dependsOnId: ID!): LinkDependencyResult!
  unlinkDependency(snippetId: ID!, dependsOnId: ID!): UnlinkDependencyResult!
  setSnippetVisibility(
    id: ID!
    visibility: SnippetVisibility!
  ): SetSnippetVisibilityResult!
}
```

### 7.1 Type and execution semantics

- `DateTime` accepts and emits valid ISO 8601 timestamps with offsets on input and canonical UTC milliseconds on output. Reject invalid timestamps before resolver execution. No custom scalar for source text.
- Encode owner-facing IDs as typed opaque strings (e.g. base64url of `Snippet:<uuid>` / `Tag:<uuid>`); use the same identity across queries and mutations. Validate type and UUID, do not treat encoding as security. `PublicSnippet.id` is the random share ID, never the internal ID. `Viewer.id` is only exposed to the logged-in viewer and is not a Node.
- Implement `Node.__resolveType` and union `__resolveType` explicitly or use trusted service discriminants; generated resolver types must enforce completeness.
- Query parsing, validation and coercion are handled by GraphQL/Yoga. Expected mutation domain failures use the typed union; invalid documents, missing authentication, invalid query arguments, and unexpected infrastructure errors use GraphQL's `errors`. Do not return stack traces, SQL, secrets or private identifiers in errors.
- For private operations, require a verified user before accessing data. `viewer` returns null when unauthenticated and may report an unverified user's own basic profile. `node` and `snippet` return null for missing/not-owned IDs once authenticated; anonymous private requests receive `UNAUTHENTICATED`. Unverified authenticated private requests receive `FORBIDDEN`.
- Use HTTP POST JSON for app operations. Yoga may return partial data and errors for a valid operation; client must handle both. Disable HTTP batch operations for MVP (DataLoader batching is independent of HTTP request batching). Use standard GraphQL transport semantics rather than forcing every error to HTTP 200.

### 7.2 Query contracts

| Query                                   | Contract                                                                                     |
| --------------------------------------- | -------------------------------------------------------------------------------------------- |
| `viewer`                                | Session-derived minimal own account profile; no lookup by arbitrary user ID                  |
| `node`                                  | Decode typed ID, owner-scoped lookup, return correct interface type                          |
| `snippet`                               | Owner-only lookup by typed snippet ID                                                        |
| `snippets`                              | Owner-scoped connection; filters combine with AND; totalCount reflects filter but not cursor |
| `tags`                                  | Owner-scoped canonical-name search, ascending name + ID pagination                           |
| `publicSnippet`                         | Validate share UUID, return restricted public projection or null; no login required          |
| `Snippet.dependencies/dependents`       | Owner-only direct neighbors; deterministic title/ID order                                    |
| `PublicSnippet.dependencies/dependents` | Only directly connected currently public snippets; omit hidden nodes and edges entirely      |
| `Tag.snippetCount`                      | Count own associated snippets, zero for unused tags; batched only when selected              |

GraphQL `totalCount` is lazily computed if requested. Fetch code only for views that need it; lists and graph node summaries select metadata, not code. Repositories should avoid unnecessary large text reads where practical while preserving loader cache completeness.

### 7.3 Mutation contracts

| Mutation               | Validation and state change                                                                                                                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createSnippet`        | Validate content, normalize tags, create snippet and associations atomically; always PRIVATE initially; dependencies linked afterward                                                                 |
| `updateSnippet`        | Validate changed fields; omitted means unchanged; explicit null clears description/filename only; reject null for required fields; reject empty patch; optional expectedUpdatedAt detects stale draft |
| `deleteSnippet`        | Owner-only; transaction removes snippet and cascades associations/edges; true if deleted, false if absent/not-owned                                                                                   |
| `setSnippetTags`       | Replace complete tag set atomically; empty array clears; create missing normalized tags; return updated snippet                                                                                       |
| `renameTag`            | Canonicalize name, reject collision with another existing tag (`CONFLICT`); retain ID; no implicit merging                                                                                            |
| `deleteTag`            | Delete only own tag and associations; true if deleted, false otherwise; update affected snippet timestamps                                                                                            |
| `linkDependency`       | Validate ownership/existence, self-link, cap and cycle; atomically add directed edge; duplicate edge is idempotent success                                                                            |
| `unlinkDependency`     | Validate both endpoints; delete edge if present; missing edge is idempotent success                                                                                                                   |
| `setSnippetVisibility` | Explicit owner-controlled PRIVATE/PUBLIC transition; idempotent when unchanged; no cascading publication                                                                                              |

All writes return only committed data. No-op link/unlink/publish requests leave timestamps unchanged. Update operations may use `expectedUpdatedAt` in a conditional SQL update; to make stale-write detection reliable, generate strictly increasing millisecond timestamps per changed snippet (e.g. greater of current clock and previous timestamp + 1 ms). Use the last loaded timestamp in the editor. Without it, the last committed update wins; this is not real-time collaboration or full version history.

### 7.4 Example operations

```graphql
fragment SnippetCard on Snippet {
  id
  title
  language
  visibility
  updatedAt
  tags {
    id
    name
  }
}

query Library($filter: SnippetFilterInput, $after: String) {
  snippets(filter: $filter, first: 20, after: $after) {
    edges {
      cursor
      node {
        ...SnippetCard
      }
    }
    pageInfo {
      endCursor
      hasNextPage
    }
    totalCount
  }
}

query ExploreSnippet($id: ID!, $showGraph: Boolean!) {
  snippet(id: $id) {
    ...SnippetCard
    code
    dependencies @include(if: $showGraph) {
      id
      title
      language
    }
    dependents @include(if: $showGraph) {
      id
      title
      language
    }
  }
}

query LibraryOverview {
  recent: snippets(first: 5) {
    edges {
      node {
        ...SnippetCard
      }
    }
  }
  publicItems: snippets(filter: { visibility: PUBLIC }, first: 5) {
    edges {
      node {
        ...SnippetCard
      }
    }
  }
}

query FindNode($id: ID!) {
  node(id: $id) {
    id
    ... on Snippet {
      title
      language
    }
    ... on Tag {
      name
      snippetCount
    }
  }
}

mutation CreateSnippet($input: CreateSnippetInput!) {
  createSnippet(input: $input) {
    __typename
    ... on Snippet {
      ...SnippetCard
    }
    ... on ValidationError {
      field
      message
      code
    }
  }
}

mutation Link($from: ID!, $to: ID!) {
  linkDependency(snippetId: $from, dependsOnId: $to) {
    __typename
    ... on Snippet {
      id
      updatedAt
      dependencies {
        id
        title
      }
    }
    ... on ValidationError {
      field
      message
      code
    }
  }
}

query SharedSnippet($shareId: ID!) {
  publicSnippet(shareId: $shareId) {
    id
    title
    filename
    language
    code
    publishedAt
    dependencies {
      id
      title
      language
    }
    dependents {
      id
      title
      language
    }
  }
}
```

GraphQL Code Generator reads `packages/graphql/schema.graphql` for resolver types (TypeScript + resolver plugin, context and domain-model mappers) and client typed documents (client preset, operation documents from web). Map DateTime explicitly to string on the client; use a consistent server representation. CI fails on invalid documents or stale generated output. Choose either committed generated files with drift checks or build-time generation; this baseline chooses committed generated output plus regeneration check.

## 8. Cursor pagination

Use forward keyset pagination for snippets and tags. `first` ranges 1–50 (default 20); `after` is optional. Back navigation can use stored page-start cursors or client history; `last`/`before` are deliberately omitted for MVP. Never silently interpret an invalid cursor as the first page.

The cursor is opaque base64url-encoded JSON with version, resource type, sort field/direction, normalized filter fingerprint, viewer-bound scope and the last row's sort value + UUID. Include an HMAC using a server-only `CURSOR_SECRET`; reject bad signature, wrong scope/filter/sort, unknown version or malformed values. Cursor payload contains no source code or email; signing does not encrypt it. Prefer an HMAC-derived scope identifier instead of the raw owner ID.

Example conceptual decoded payload:

```json
{
  "v": 1,
  "resource": "snippets",
  "sort": "UPDATED_AT",
  "direction": "DESC",
  "scope": "opaque-viewer-binding",
  "filter": "canonical-filter-fingerprint",
  "value": "2026-11-29T10:00:00.000Z",
  "id": "d3b8abca-2835-4c4e-bd56-482258356e3a"
}
```

- Sort by `(selected_sort_value, id)` in the same direction for both terms. Title uses the exact `lower(title) COLLATE "C"` value from SQL, not a JavaScript approximation. Tags use canonical name + UUID with fixed deterministic collation.
- DESC example: `WHERE owner_id = $owner AND (updated_at, id) < ($time, $id) ORDER BY updated_at DESC, id DESC LIMIT first + 1`. ASC uses `>` and ascending order. Add the same filters to every query.
- Retrieve one extra row to calculate `hasNextPage`, discard it, encode cursors for actual returned rows; empty results have null start/end cursors. `hasPreviousPage` is computed using a matching existence check before the returned first row, or on an empty cursor page by checking rows at/before the boundary; no cursor means false. Count uses the same owner/filter predicates, ignoring cursor.
- For exact per-response consistency, compute page rows and any requested metadata using the same read snapshot or statement. Counts across different requests are not a stable snapshot. Insertions/deletions and changes to sort keys can still move items between pages. Reset pagination on filter/sort changes and mutations; no guarantee of snapshot-consistent pagination across requests.
- Use generated TypeScript types and parameterized SQL; no user-controlled raw sort expressions. Invalid cursor/first yields a controlled `BAD_USER_INPUT` GraphQL error.

## 9. Dependency graph architecture

### 9.1 Business invariants

1. All endpoints must exist and belong to the same authenticated owner.
2. A node cannot depend on itself; duplicate edges are idempotent.
3. Every graph must remain acyclic (even when some nodes are private).
4. Edges are deleted automatically when either endpoint disappears.
5. MVP hard caps: 50 incoming and 50 outgoing edges per snippet, 2,000 snippets per account, 500 tags per account, 20 tags per snippet. These are adjustable server-enforced starting limits, not product pricing commitments.
6. A graph edge is a manually declared relationship, not proof that the underlying source code imports the target or can run successfully. Source edits do not automatically change links.

### 9.2 Cycle detection and concurrent writes

For a proposed `A → B`, check whether B can already reach A through outgoing edges. If so, adding the edge would create a cycle. Use a parameterized recursive CTE with `UNION` (deduplicate visited IDs); all recursive edges are owner-scoped. The per-owner graph size cap bounds traversal.

```sql
-- Executed inside the graph write transaction after acquiring the owner lock.
WITH RECURSIVE reachable(id) AS (
  SELECT $2::uuid
  UNION
  SELECT d.depends_on_id
  FROM snippet_dependencies d
  JOIN reachable r ON d.snippet_id = r.id
  WHERE d.owner_id = $1
)
SELECT EXISTS (SELECT 1 FROM reachable WHERE id = $3::uuid) AS would_cycle;
-- $1 = owner, $2 = proposed target B, $3 = proposed source A
```

Use a transaction-level per-owner lock: `SELECT id FROM "user" WHERE id = $owner FOR UPDATE` as the first SQL statement after starting a READ COMMITTED transaction. All graph writes (link, unlink, delete snippet) take this lock before reading edges; create/delete snippet and tag creation/deletion/association operations also take it to serialize quota and multi-record changes. Update snippet and visibility changes follow the same lock ordering for predictable mutation consistency. All application writers must cooperate; no ad-hoc graph writes in migrations/admin tools. This coarse lock favors correctness over write concurrency for a personal library; revisit if collaborative writes become a feature.

Link workflow:

1. Acquire owner lock; fail closed if user no longer exists.
2. Load both endpoints with owner filter; reject missing endpoint and self-link.
3. If edge exists, return success without changing timestamps.
4. Check degree caps; run reachability query; reject cycle.
5. Insert edge, advance source timestamp and commit.
6. Clear request loaders for affected snippets/relationships and return updated source.

Rollback on any failure. Use bounded timeouts and handle transient deadlocks/serialization errors with bounded retries for safe transaction bodies; return a retryable error when exhausted. Do not perform email/HTTP side effects inside retried transactions. Test opposing simultaneous links and a three-node concurrent cycle on real PostgreSQL; in the latter, at least one edge must fail. Foreign keys alone cannot prevent cycles.

### 9.3 Graph explorer

React Flow consumes graph metadata, not entire code bodies. Node identity is the typed snippet ID in the workspace or share ID in public view. Edge direction always means dependent → dependency. Render outgoing/incoming edges with arrowheads and legend. Use a simple deterministic layered layout (depth relative to selection, tie-break by title/ID); optional layout library can be evaluated later.

Fetch one-hop neighbors of a selected node, then expand additional nodes on demand. Maintain a deduplicated map keyed by node ID and directed edge pair; do not confuse the same node reached by multiple paths with a cycle. A public node with only private neighbors appears isolated; do not show placeholders or counts of hidden neighbors. Use a maximum of 200 visible nodes in the client graph at a time; prompt the user to collapse or focus a node to continue. This UI cap does not truncate the underlying stored graph. Nested GraphQL queries are supported for learning and simple details, but graph navigation primarily uses bounded one-hop operations. Keep graph selection in route/local state, and preserve zoom/pan on ordinary metadata edits.

Future dependency-aware export can use topological ordering with dependencies before dependents (reverse of the displayed edge convention); filenames, import paths, duplicate names, missing dependencies and external package declarations must be addressed in that later specification. MVP does not export dependency trees.

## 10. Request-scoped DataLoader design

Instantiate new loaders per GraphQL request, after authentication. They receive repositories and a fixed access scope. Never use a process-wide loader cache or reuse a request context between users.

| Loader                                | Key          | Batch behavior                                                      |
| ------------------------------------- | ------------ | ------------------------------------------------------------------- |
| ownerSnippetById                      | UUID         | Query owner + ID IN list; missing → null                            |
| ownerTagById                          | UUID         | Same owner constraint                                               |
| ownerTagsBySnippet                    | snippet UUID | Join tag links and tags by owner; group per source                  |
| ownerDependencies                     | snippet UUID | Join outgoing edges to authorized targets                           |
| ownerDependents                       | snippet UUID | Join incoming edges to authorized sources                           |
| ownerTagCount                         | tag UUID     | Group association count by tag and owner                            |
| publicSnippetByShareId                | share UUID   | Query only PUBLIC rows with current share ID                        |
| publicDependencies / publicDependents | share UUID   | Resolve current public source and public targets in one scoped join |

Each batch returns exactly one result per input key in input order; use empty arrays for authorized entities with no relations. Cap loader batch sizes (initially 100) and parameterize queries. Public loaders have separate keyspaces and never prime from owner-only results. Prime only with complete compatible projections and never with partial rows masquerading as complete entities.

Mutations commit before cache invalidation. Since GraphQL can execute multiple top-level mutations serially within a request, invalidate all affected owner/public loader keys after every committed write. Simpler safe MVP implementation: clear all request-scoped relationship/entity loaders after a mutation, then reload returned entities. This avoids stale inverse relationships and publication state. Other requests are unaffected because loaders are request-local. Test N+1 behavior by counting SQL queries for a representative list, not just by asserting DataLoader is installed.

## 11. Apollo Client and frontend data flow

Use one browser Apollo client per active identity/session epoch. Public share pages use a separate public-only client or `no-cache` queries, never the owner's normalized graph cache. Do not persist source code or Apollo cache to localStorage. Clear and dispose/recreate the client on sign-out, sign-in as a different account, or session loss; abort/ignore stale in-flight responses so another user's results cannot repopulate a cleared cache. SSR clients must be request-scoped.

Cache rules:

- `Snippet`, `Tag`, `PublicSnippet` use their `__typename` and `id` as identity. Public projection is a distinct typename and ID space.
- Connection field policies key `snippets` by canonical `filter` and `sort`, `tags` by canonical `search`; `first` and `after` are pagination arguments. Use a merge function that appends cursor pages, deduplicates by entity ID, replaces on a first-page refetch, and retains correct combined pageInfo/count. Do not mix different filters/sorts. Keep only one pagination request in flight per list or explicitly reconcile out-of-order pages.
- Query detail on selection (cache-and-network for owner views); public share pages always fetch fresh data and bypass persistent caches. Owner session loss must clear displayed private content and redirect to login.
- Editor form state holds unsaved draft separately from Apollo. Warn on navigation if dirty. Do not silently overwrite a draft when a background query refreshes.

| Mutation                     | MVP cache strategy                                                                                                |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Create                       | Refetch active library and tags; reset pagination; select returned ID                                             |
| Edit                         | Merge returned fields; refetch list because order/search may change; retain draft on conflict                     |
| Set tags / rename/delete tag | Refetch active tag list, library and affected selected detail                                                     |
| Link/unlink                  | Refetch selected detail and affected expanded graph nodes, both directions; reset list if timestamp order changed |
| Delete                       | Evict deleted entity, garbage collect, refetch library and graph; clear deleted selection                         |
| Publish/unpublish            | Refetch owner detail/library and clear any local public-view data; no shared CDN cache                            |

Start with explicit refetch/invalidation for correctness; optimize targeted cache modifications after tests. Normalized caching updates entity fields, not connection membership or inverse graph relationships automatically. Avoid optimistic publication or dependency writes until the server confirms permissions and invariants. Display union error messages inline; handle network errors, partial GraphQL responses and expired sessions separately.

## 12. Public sharing

### 12.1 Publication model

`PRIVATE` is the database and API default. `PUBLIC` means anyone possessing the URL may view and copy the current snippet without logging in. There is no global search, feed or marketplace. Public URLs are not an authorization secret; recipients may redistribute them. Use `noindex` and no sitemap inclusion, but do not promise invisibility to search engines or recipients.

- Publish: owner confirms a warning that code and selected public metadata become accessible, then calls `setSnippetVisibility(PUBLIC)`. Generate a random UUID share ID and set publication timestamp in the same transaction.
- Share URL: `<WEB_ORIGIN>/s/<shareId>`. Copy button uses the canonical web origin. URLs contain neither owner ID nor internal snippet ID.
- Updating a public snippet updates the currently shared content; no immutable version snapshot exists in MVP.
- Unpublish: atomically change visibility to PRIVATE and clear share ID/publishedAt. Old URL becomes not found. Republishing generates a new random share ID. Deleting a snippet revokes its link via deletion.
- Public GraphQL schema excludes owner identity, email, tags, internal IDs and private counts. It exposes title, description, filename, language, source code, public timestamps, and only direct public-to-public neighbors. Public-to-private-to-public traversal cannot bridge the hidden node.
- The public projection is always used on `/s/[shareId]`, even if the owner is viewing it. No public resolver delegates to an owner-only loader.
- Every request checks current visibility. Public responses and pages are dynamic and `no-store`; do not use static generation, ISR, CDN caches or service worker persistence. A previously loaded page or copied code cannot be remotely erased. A request already in flight before revocation may complete; revocation applies to subsequent authorized reads.

### 12.2 Secret exposure warning

Source text can contain passwords, tokens, internal URLs, personal data or proprietary code. On publication, warn users to review their code and description and confirm they have the right to share them. A lightweight client-side secret-pattern warning can help but is not a security guarantee; never send source code to a third-party scanning service without a separate design and consent. Do not execute code, render it as HTML or auto-fetch URLs found in snippets.

## 13. Frontend architecture and user experience

### 13.1 Routes

| Route                                 | Purpose                                     | Access                                                      |
| ------------------------------------- | ------------------------------------------- | ----------------------------------------------------------- |
| `/`                                   | Landing page, product explanation           | Public                                                      |
| `/sign-in`, `/sign-up`                | Email/password and social auth              | Public                                                      |
| `/verify-email`                       | Verification status and resend              | Public/auth flow                                            |
| `/forgot-password`, `/reset-password` | Account recovery                            | Public/auth flow                                            |
| `/library`                            | Workspace list, filters and empty selection | Verified user                                               |
| `/library/new`                        | Create snippet with editor/file import      | Verified user                                               |
| `/library/[id]`                       | Selected snippet, editor and graph          | Owner                                                       |
| `/tags`                               | Manage private tags                         | Verified user                                               |
| `/settings`                           | Account, sessions, theme                    | Authenticated user; require verification for app operations |
| `/s/[shareId]`                        | Read-only public snippet                    | Public                                                      |

OAuth callback paths are forwarded to the auth API, not rendered pages. Treat route authorization as UX; server checks remain mandatory. Account self-deletion/export is a future UI feature unless required by launch privacy obligations; provide a controlled account-deletion process before public launch, including cascade and backup-retention disclosure.

### 13.2 Workspace layout

```text
┌───────────────────────────────────────────────────────────────────┐
│ Logo / Library                               + New snippet / User │
├───────┬───────────────────┬───────────────────────┬───────────────┤
│ Nav   │ Search / Filters  │ Title / language      │ Graph         │
│       │                   │ Tags / visibility     │               │
│       │ Snippet list      │                       │ Dependencies  │
│       │                   │ Monaco code editor    │ Dependents    │
│       │                   │                       │               │
│       │ Load more         │ Save / Copy / Share   │ Link / unlink │
└───────┴───────────────────┴───────────────────────┴───────────────┘
```

Desktop: resizable library/editor/graph panels where practical; mobile: sequential list/detail/graph tabs or drawers, not a squeezed desktop workspace. Use shadcn dialogs for publish and destructive actions, clear loading/error/empty states, keyboard navigation, accessible labels and visible focus. Make graph relationships available as a semantic list with links; do not require mouse-only node interaction. Theme preference may be stored locally (non-sensitive).

Monaco loads dynamically client-side; configure workers and test them on production Vercel. Map GraphQL language enums to Monaco language IDs (`CPP` → `cpp`, etc.). Fall back to plain text for unsupported formats. Disable automatic formatting of imported code and preserve line endings where possible. Use escaped text/Monaco read-only mode for public code; no `dangerouslySetInnerHTML` with source. Public share pages should be lightweight; a safe syntax-highlighted viewer is sufficient instead of full editor. Code copy is explicit user action.

### 13.3 Single-file import

Use browser File API to read one selected text file, check byte size before reading, decode as UTF-8 with invalid-encoding rejection, reject NUL-containing/binary content, detect language by extension and use filename as title suggestion. Show preview and allow user to edit metadata before saving. Unknown text extensions fall back to PLAINTEXT and manual selection; reject directory/archives and oversized files. Send the extracted text through `createSnippet`, not multipart upload. Validate everything again on API. No S3/R2, temporary server files or code execution.

### 13.4 Primary user journeys

1. Register → verify email or sign in through OAuth → land in empty library → create snippet manually or import file.
2. Save code and tags → search/filter → select existing snippet → edit/save/copy.
3. Link two owned snippets → explore both directions → attempt cycle → show typed validation error → unlink if needed.
4. Open share dialog → review warning → publish → copy URL → anonymous visitor sees only allowed public data → owner revokes → visitor's next request returns not found.

## 14. Security, validation and abuse controls

Initial limits below are design defaults, not measured production capacity. Tune with testing before launch; enforce server-side rather than relying on UI.

| Input / operation | Limit or rule                                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Title             | Trimmed, 1–120 Unicode code points                                                                                              |
| Description       | Optional, max 2,000 code points                                                                                                 |
| Source code       | Non-whitespace, max 65,536 UTF-8 bytes, no NUL; retain original text                                                            |
| Filename          | Optional safe basename, max 255 code points, no slash/backslash/NUL or dot/dot-dot names                                        |
| Tag               | Canonicalized 1–40 code points; max 20 unique tags per snippet                                                                  |
| Search            | Trimmed, max 200 code points                                                                                                    |
| Page size         | 1–50                                                                                                                            |
| Graph / quota     | §9 caps enforced transactionally                                                                                                |
| GraphQL HTTP body | Initial max 1 MiB decoded body; enforce before parsing, reject excessive streaming/compressed expansion                         |
| GraphQL operation | One operation per request; cap document bytes (e.g. 32 KiB), depth 8, aliases 20, expanded field complexity and response budget |
| Query execution   | Bounded database statement and application deadlines; cancel where supported                                                    |

Use GraphQL validation/security plugins compatible with the pinned Yoga version or implement a tested validation rule. Depth limits alone are insufficient: aliases, fragments and high-fanout relations multiply cost. Estimate worst-case selected fields with page/degree caps and fragment expansion, enforce a conservative initial cost budget (e.g. 5,000 weighted units), weight code fields by maximum bytes, and limit high-cost response shapes before resolver execution. Budget and exact weighting need verification against representative operations; permit the documented MVP queries while rejecting pathological nested code selections. Disable public GraphiQL and unrestricted introspection in production by default; CI generates types from SDL. This is defense in depth, not an authorization mechanism.

Rate-limit by trusted client IP and authenticated user with different budgets for auth, public reads and private operations (starting targets: auth 10 attempts/min/IP where appropriate, public 60/min/IP, private 120/min/user). Respect proxy IP trust boundaries. Use a shared/persistent or gateway-enforced limiter when horizontally scaled; an in-memory limiter is acceptable only for development or a single replica and resets on restart. A durable distributed limiter is not assumed present in the agreed stack; select a supported gateway/service or PostgreSQL-backed approach before multi-replica public launch. Use Better Auth built-in endpoint protections in addition, with production-appropriate configuration.

Additional security requirements:

- Validate all runtime environment variables; separate browser-safe and server-only variables. Keep secrets, session tokens, auth callbacks and code content out of logs.
- Parameterized SQL only; database constraints plus owner scoping. Never use raw input as a SQL identifier or filename path. Use least-privilege DB roles (runtime DML, separate migration DDL role where feasible).
- HTTPS, secure cookies, CSRF/origin checks, fixed redirect allowlists, no wildcard credentialed CORS, OAuth state verification and secure callback proxy forwarding.
- Configure CSP, frame protections, MIME sniffing protection and referrer policy. Validate Monaco worker CSP requirements; avoid broad unsafe directives without justification. No third-party scripts on pages that expose source unless reviewed.
- Mask unexpected errors, bound resources, monitor abuse, use dependency vulnerability checks and secret scanning in CI.
- Use synthetic fixtures in development; no copying user snippets into analytics, logs or staging. Provide user-visible privacy and acceptable-use notices before launch; define account deletion and data retention procedures.
- Public pages show only approved public content. Consider a reporting/contact mechanism for abusive shared content before broad release.

## 15. Environment configuration

Use local ignored `.env` files and deployment secret stores. Commit only `.env.example` with empty/sample values. Do not expose `DATABASE_URL`, `BETTER_AUTH_SECRET`, `CURSOR_SECRET`, OAuth client secrets, Resend key or proxy secret to the browser.

```dotenv
# apps/api — server only
NODE_ENV=development
PORT=4000
WEB_ORIGIN=http://localhost:3000
DATABASE_URL=
DATABASE_URL_UNPOOLED=
BETTER_AUTH_URL=http://localhost:3000
BETTER_AUTH_SECRET=
CURSOR_SECRET=
PROXY_SHARED_SECRET=
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
RESEND_API_KEY=
EMAIL_FROM=

# apps/web — server only (used by forwarding handler)
API_INTERNAL_URL=http://localhost:4000
# PROXY_SHARED_SECRET must match the API in production
# WEB_ORIGIN must match the canonical deployment origin

# Browser: use relative /graphql and /api/auth paths, no API secret.
```

These names form the project-level config contract; map OAuth names to the installed Better Auth configuration rather than assuming automatic discovery. Set a verified Resend sending domain and restrict email links to canonical frontend routes. Use independent secrets and OAuth apps/callback allowlists for production vs development/staging. Preview environments should use a separate controlled auth origin/database or disable auth; never wildcard trust arbitrary preview domains.

## 16. Deployment and operations

### 16.1 Independent applications from a single repository

| Platform | Deployable | Configuration                                                                                                           |
| -------- | ---------- | ----------------------------------------------------------------------------------------------------------------------- |
| Vercel   | `apps/web` | Next.js build; workspace access to shared schema/config; server-side proxy variables                                    |
| Railway  | `apps/api` | Node HTTP process; use repo root build context so workspace packages and lockfile are available; expose configured PORT |
| Neon     | PostgreSQL | Separate development/test/production branches or databases; pooled runtime and direct migration connections             |

Deploy both projects from the same GitHub repository. Vercel root directory may be `apps/web` with access to files outside it enabled as required by monorepo settings. Railway should build from repository root with filtered pnpm commands or an explicit Dockerfile; do not set an isolated build context that excludes `packages/` and the root lockfile. Exact build settings depend on installed package versions and platform configuration; validate with real deployments. Build commands must run codegen and build dependent workspace packages before the app. Bind API to `0.0.0.0:$PORT`. Keep a production custom frontend origin stable before OAuth rollout. No domain name is selected yet.

### 16.2 Release process

1. Pull request: frozen-lockfile install, codegen drift check, lint, typecheck, unit/integration tests, build both apps, check migrations and schema changes.
2. Merge: apply reviewed backward-compatible DB migrations once via controlled job using direct DB connection; deploy API; verify readiness and public/private smoke tests; deploy web against compatible API.
3. Smoke test login/verification/OAuth, session cookies and CSRF, snippet CRUD, graph mutation, share/revoke from separate browsers.
4. Rollback app release to compatible previous revision when needed; do not automatically roll back destructive DB migrations. Use expand-contract for breaking changes and document recovery.

Keep health endpoints minimal. `/healthz` reports process liveness without exposing internals; `/readyz` checks DB connectivity with a short timeout and indicates readiness. Structured logs include request ID, operation name (not raw documents/variables), elapsed time, status and safe error code. Monitor DB pool saturation, SQL count, p95 latency, rate-limit rejections, email/OAuth failures and error rate. Avoid logging code or credentials. Graceful shutdown drains requests and closes pool. Test backup restore using the actual selected Neon plan before production.

## 17. Testing and acceptance criteria

Use Vitest for unit tests and GraphQL service/integration tests, plus a real isolated PostgreSQL test database for constraints and concurrency. A disposable test Neon branch or local PostgreSQL instance with the same migration schema is acceptable. Do not rely solely on mocked repositories to validate database invariants. Browser end-to-end tests are recommended (Playwright may be added as a supporting test tool; not a required framework choice). Manually verify actual OAuth/email delivery and production cookie behavior; use test doubles for deterministic CI email/provider tests.

| Test area      | Acceptance criterion                                                                                                                                                                      |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth           | Register, verify, sign in/out, reset password, OAuth callback, revoke session; expired or revoked session cannot access private operations                                                |
| Isolation      | Alice cannot read/edit/delete/link Bob's snippets via direct IDs, Node interface, aliases, nested fields, cursors or guessed IDs                                                          |
| CRUD           | Create/paste/import/edit/copy/delete works; invalid content returns typed error; source formatting preserved; stale editor timestamp rejected                                             |
| Tags           | Case/whitespace duplicates deduplicate within owner; another owner may have same tag; rename conflict handled; counts accurate after changes                                              |
| Graph          | A→B→C allowed; C→A and A→A rejected; duplicates idempotent; unlink updates both directions; delete cascades; cross-owner FK rejects invalid direct insert                                 |
| Concurrency    | Concurrent opposing edges cannot both commit; quota caps cannot be exceeded by simultaneous writes; rollback leaves no orphan links                                                       |
| Pagination     | Same timestamp/title ties deterministic; no duplicates on unchanged dataset; invalid/tampered/wrong-filter/wrong-owner cursor rejected; empty page metadata correct                       |
| DataLoader     | Batch lookup returns results in input order; query count bounded by relation layers rather than list length; no cross-request cache; serial mutations see committed state                 |
| Public sharing | New snippet private; anonymous share works only after publish; private dependencies/dependents/tags omitted at every depth; revocation/deletion invalidates old URL; republish rotates ID |
| Cache          | Create/edit/delete/tag/link/publish update affected UI; changing filters resets list; logout/login does not retain previous user's data, including delayed responses                      |
| Security       | Deep/aliased/oversized queries rejected; forged Origin and proxy header fail; code with HTML/script remains inert; OAuth redirects and multiple cookies preserved                         |
| UI             | Keyboard-friendly editor/library, graph list alternative, responsive layout, theme switching, visible errors and loading/empty states                                                     |
| Deployment     | Both apps independently build from clean clone; migration applies once; Vercel proxy to Railway works; Neon readiness succeeds                                                            |

GraphQL contract tests should execute operations against the real schema, assert `__typename` and stable error codes, validate example documents, and test union narrowing. For public/private regression tests, seed intentionally mixed-visibility graphs and test a logged-in owner, another user and anonymous visitor against the same share URL. Verify absence of private metadata, not merely absence of source code. Test performance with representative quota-sized synthetic libraries; set latency objectives after measuring real workload.

## 18. Implementation roadmap

The original one-day target is superseded by the expanded MVP. These phases define dependency order and completion gates, not promised delivery dates.

| Phase                    | Work                                                                                                          | Exit criteria                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 0 — Scaffold             | Install pnpm; create workspace, Next.js and Node API; Neon dev DB; environment validation; lint/typecheck; CI | Both apps start with root command; health endpoint and DB connectivity work          |
| 1 — Identity             | Better Auth schema, email/password, verification/reset, OAuth, proxy, session context                         | Two users can sign in independently; production-like cookie and isolation tests pass |
| 2 — Core GraphQL         | SDL, codegen, database application schema, snippet CRUD, tags, Node/unions/enums                              | GraphiQL/test operations pass; DB constraints and typed errors verified              |
| 3 — Retrieval            | Filters, search, cursor pagination, DataLoader, typed documents and Apollo cache                              | Pagination and N+1 tests pass; owner library loads correctly                         |
| 4 — Workspace            | shadcn layout, Monaco, file import, editor/save/copy, tags UI and themes                                      | Complete private library journey works                                               |
| 5 — Graph                | Transactional cycle checks, link/unlink, relation resolvers, React Flow, graph cache updates                  | Concurrency and graph invariants pass; visual navigation works                       |
| 6 — Sharing              | Publication mutation, public projection, read-only route and revocation                                       | Anonymous sharing and private metadata isolation tests pass                          |
| 7 — Production readiness | Query limits, rate limits, security headers, CI/deploy, observability, privacy/deletion procedures            | All acceptance criteria pass in deployed smoke tests; release review complete        |

Security is built throughout phases, not deferred until phase 7: identity, ownership, input limits and transaction constraints must exist before corresponding functionality. Phase 7 hardens and verifies them. Do not publicly launch an unfinished phase without access protection.

## 19. Future roadmap

- **Developer productivity:** version history, collections, multi-file import, dependency-aware export, external package declarations, GitHub Gist import/export.
- **Code intelligence:** language-specific parsing, automatic dependency suggestions with human confirmation, repository import, import-path and filename resolution.
- **Platform:** public discovery opt-in, team workspaces, collaboration, CLI/editor integrations, optional centralized identity migration. These require separate tenancy, authorization, versioning and privacy designs; do not pre-implement speculative infrastructure now.

## 20. Decisions, limitations and implementation checkpoints

The agreed stack, authentication methods, sharing scope, manual links and standalone product identity are settled. This revision introduces implementation defaults where the conversation did not specify exact mechanics: same-origin proxy with a server credential, forward-only pagination, typed opaque owner IDs, random rotating public share IDs, a deliberately limited public projection without tags/owner data, per-owner transaction locking, quota/validation limits, version pins deferred to setup, optional stale-write protection and explicit refetch-first Apollo policy. These are documented so they can be reviewed rather than mistaken for previously agreed requirements.

Before implementation/launch, verify the exact Better Auth/Yoga/Next.js/Apollo/Drizzle versions and integration APIs, proxy Set-Cookie/redirect behavior on Vercel, provider configuration, domain and email setup, Neon connection/pool/backup limits, query cost budgets and production rate-limiter choice. The document supplies SDL, relational constraints, API behavior and test gates but does not contain generated migrations or runnable application code. No live services have been provisioned and no application tests have been run. The proposed public sharing does not guarantee removal of previously copied code, and keyset pagination is not a cross-request snapshot.

## 21. References

Original source: `Developer Snippet & Dependency Explorer Architecture.markdown`, supplied by the project owner, plus the subsequent architecture decisions. The following official implementation references were used to verify the design direction; exact library APIs must be checked again against the pinned versions.

- Better Auth: [Configuration options](https://better-auth.com/docs/reference/options), [Security](https://better-auth.com/docs/reference/security), [Cookies](https://better-auth.com/docs/concepts/cookies).
- GraphQL Yoga: [Context](https://the-guild.dev/graphql/yoga-server/docs/features/context), [Production preparation](https://the-guild.dev/graphql/yoga-server/docs/prepare-for-production), [Error masking](https://the-guild.dev/graphql/yoga-server/docs/features/error-masking), [CORS](https://the-guild.dev/graphql/yoga-server/docs/features/cors).
- Drizzle: [Neon integration](https://orm.drizzle.team/docs/connect-neon), [Neon and migrations](https://orm.drizzle.team/docs/get-started/neon-new).
- Apollo Client: [Pagination key arguments](https://www.apollographql.com/docs/react/pagination/key-args), [Advanced caching](https://www.apollographql.com/docs/react/caching/advanced-topics).
- Additional implementation documentation: [pnpm](https://pnpm.io/), [GraphQL Code Generator](https://the-guild.dev/graphql/codegen), [React Flow](https://reactflow.dev/), [Neon](https://neon.com/docs), [Resend](https://resend.com/docs), [Vercel](https://vercel.com/docs), [Railway](https://docs.railway.com/).
