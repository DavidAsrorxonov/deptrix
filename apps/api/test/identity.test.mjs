import test from "node:test";
import { hashPassword } from "better-auth/crypto";
import { once } from "node:events";
import { randomBytes, randomUUID } from "node:crypto";
import assert from "node:assert";
import { runSnippetContract } from "./snippet-contract.mjs";
import { testLibrarySearch } from "./library-search.mjs";
import { testLibraryPagination } from "./library-pagination.mjs";
import { testLibraryBatching } from "./library-batching.mjs";
import { testLibraryOperations } from "./library-operations.mjs";
import { testDependencyGraph } from "./dependency-graph.mjs";

test("private viewer and session isolation", async (t) => {
  const dbUrl = new URL(process.env.TEST_DATABASE_URL);
  assert.equal(dbUrl.hostname, "127.0.0.1");
  assert.equal(dbUrl.pathname, "/deptrix_ci");

  const origin = "https://deptrix.test";
  const secret = randomBytes(32).toString("hex");
  Object.assign(process.env, {
    DATABASE_URL: dbUrl.href,
    WEB_ORIGIN: origin,
    BETTER_AUTH_URL: origin,
    BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
    CURSOR_SECRET: randomBytes(32).toString("hex"),
    PROXY_SHARED_SECRET: secret,
    EMAIL_FROM: "test@example.com",
    RESEND_API_KEY: "unused",
    GITHUB_CLIENT_ID: "unused",
    GITHUB_CLIENT_SECRET: "unused",
    GOOGLE_CLIENT_ID: "unused",
    GOOGLE_CLIENT_SECRET: "unused",
  });

  const { server } = await import("../dist/app.js");
  const { pool } = await import("../dist/database.js");
  const ids = [];
  t.after(async () => {
    try {
      if (server.listening)
        await new Promise((resolve) => server.close(resolve));
      await pool.query('DELETE FROM "user" WHERE id = ANY ($1::text[])', [ids]);
    } finally {
      await pool.end();
    }
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api/auth`;
  function request(path, { cookie, body, requestOrigin = origin } = {}) {
    const headers = new Headers({
      "x-deptrix-proxy-secret": secret,
      origin: requestOrigin,
    });
    if (cookie) headers.set("cookie", cookie);
    if (body) headers.set("content-type", "application/json");
    return fetch(base + path, {
      method: body ? "POST" : "GET",
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  const password = randomBytes(24).toString("hex");
  const passwordHash = await hashPassword(password);
  async function createUser() {
    const id = randomUUID();
    const email = id + "@example.com";
    ids.push(id);
    await pool.query(
      'INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, $2, $3, true)',
      [id, "Test User", email],
    );
    await pool.query(
      "INSERT INTO account (id, account_id, provider_id, user_id, password, updated_at) VALUES ($1, $2, $3, $2, $4, now())",
      [randomUUID(), id, "credential", passwordHash],
    );

    return { id, email };
  }

  async function signIn(user) {
    const res = await request("/sign-in/email", {
      body: { email: user.email, password },
    });
    assert.equal(res.status, 200);
    const cookies = res.headers.getSetCookie();
    const sessionCookie = cookies.find((value) =>
      value.split("=", 1)[0].endsWith("session_token"),
    );
    assert.ok(sessionCookie, "expected a session cookie");
    for (const flag of ["Secure", "HttpOnly", "SameSite=Lax"]) {
      assert.ok(
        sessionCookie.toLowerCase().split(/;\s*/).includes(flag.toLowerCase()),
        flag,
      );
    }
    assert.ok(
      !/(?:^|;)\s*domain=/i.test(sessionCookie),
      "expected a host-only cookie",
    );
    return cookies.map((value) => value.split(";", 1)[0]).join("; ");
  }

  const anonymous = await request("/viewer");
  assert.equal(anonymous.status, 401);
  assert.equal(await anonymous.text(), "");
  assert.equal(anonymous.headers.get("cache-control"), "no-store");
  assert.equal((await fetch(base + "/viewer")).status, 403);

  const alice = await createUser();
  const bob = await createUser();
  const a1 = await signIn(alice);
  const a2 = await signIn(alice);
  const b = await signIn(bob);
  function graph(
    headers = {},
    operation = {
      query: "{ viewer { id name email emailVerified image } }",
    },
  ) {
    return fetch(new URL("/graphql", base), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-deptrix-proxy-secret": secret,
        ...headers,
      },
      body: JSON.stringify(operation),
    });
  }

  async function expectProfile(headers, expected) {
    const res = await graph(headers);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.deepStrictEqual(await res.json(), { data: { viewer: expected } });
  }

  await expectProfile({}, null);
  for (const [cookie, user] of [
    [a1, alice],
    [b, bob],
  ]) {
    await expectProfile(
      { origin, cookie },
      {
        ...user,
        name: "Test User",
        emailVerified: true,
        image: null,
      },
    );
  }
  assert.equal((await graph({ cookie: a1 })).status, 403);
  assert.equal(
    (await graph({ cookie: a1, origin: "https://other.test" })).status,
    403,
  );
  assert.equal((await graph({ "content-type": "text/plain" })).status, 415);
  assert.equal((await graph({ "x-deptrix-proxy-secret": "" })).status, 403);

  const send = async (cookie, query, variables) =>
    (
      await graph(cookie ? { origin, cookie } : {}, { query, variables })
    ).json();

  const fields =
    "id title code visibility createdAt description filename updatedAt tags { id name }";
  const create = `mutation ($input: CreateSnippetInput!) {
    createSnippet(input: $input) {
      __typename
      ... on Snippet { ${fields} }
      ... on ValidationError { field reason: code message }
    }
  }`;
  const read = `query ($id: ID!) { snippet(id: $id) { ${fields} } }`;
  const input = {
    title: "  Example  ",
    description: "Original note",
    filename: "example.sql",
    language: "SQL",
    code: "  SELECT 1;\n",
    tags: [" SQL ", "sql"],
  };
  const created = await send(a1, create, { input });
  assert.equal(created.errors, undefined, JSON.stringify(created.errors));
  const saved = created.data.createSnippet;
  assert.equal(saved.__typename, "Snippet");
  assert.equal(saved.visibility, "PRIVATE");
  assert.equal(saved.title, "Example");
  assert.equal(saved.code, input.code);
  assert.equal(saved.createdAt, new Date(saved.createdAt).toISOString());
  assert.deepStrictEqual(
    saved.tags.map((tag) => tag.name),
    ["sql"],
  );
  const { id } = saved;

  const nodeById = "query One($id: ID!) { node(id: $id) { __typename id } }";

  await t.test(
    "node resolves private snippets and tags for their owner",
    async () => {
      const pair = `query Pair($snippetId: ID!, $tagId: ID!) {
      item: node(id: $snippetId) {
        __typename id createdAt updatedAt
        ... on Snippet { title }
      }
      label: node(id: $tagId) {
        __typename id createdAt updatedAt
        ... on Tag { name snippetCount }
      }
      direct: snippet(id: $snippetId) { id }
    }`;
      const tag = saved.tags[0];
      const variables = { snippetId: id, tagId: tag.id };
      const ownNodes = await send(a1, pair, variables);
      assert.equal(ownNodes.errors, undefined, JSON.stringify(ownNodes.errors));
      assert.deepStrictEqual(ownNodes.data.item, {
        __typename: "Snippet",
        id,
        createdAt: saved.createdAt,
        updatedAt: saved.updatedAt,
        title: saved.title,
      });
      const { createdAt, updatedAt, ...label } = ownNodes.data.label;
      assert.equal(createdAt, new Date(createdAt).toISOString());
      assert.equal(updatedAt, new Date(updatedAt).toISOString());
      assert.deepStrictEqual(label, {
        __typename: "Tag",
        ...tag,
        snippetCount: 1,
      });
      assert.deepStrictEqual(ownNodes.data.direct, { id });

      assert.deepStrictEqual(await send(b, pair, variables), {
        data: { item: null, label: null, direct: null },
      });
      const missing = Buffer.from("Snippet:" + randomUUID()).toString(
        "base64url",
      );
      assert.deepStrictEqual(await send(a1, nodeById, { id: missing }), {
        data: { node: null },
      });

      for (const invalid of [
        "bad-id",
        Buffer.from("Viewer:" + randomUUID()).toString("base64url"),
        id + "=",
      ]) {
        const result = await send(a1, nodeById, { id: invalid });
        assert.equal(result.errors[0].extensions.code, "BAD_USER_INPUT");
      }
      const anonymous = await send(null, nodeById, { id });
      assert.equal(anonymous.errors[0].extensions.code, "UNAUTHENTICATED");
    },
  );

  const own = await send(a1, read, { id });
  const { __typename, ...expected } = saved;
  assert.deepStrictEqual(own, { data: { snippet: expected } });
  assert.deepStrictEqual(await send(b, read, { id }), {
    data: { snippet: null },
  });
  assert.equal(
    (await send(a1, read, { id: saved.tags[0].id })).errors[0].extensions.code,
    "BAD_USER_INPUT",
  );
  assert.equal(
    (await send(null, create, { input })).errors[0].extensions.code,
    "UNAUTHENTICATED",
  );

  const rejected = await send(a1, create, {
    input: { ...input, code: " \n", tags: ["unused"] },
  });
  const failure = rejected.data.createSnippet;
  assert.deepStrictEqual(
    [failure.__typename, failure.field, failure.reason],
    ["ValidationError", "code", "INVALID_INPUT"],
  );
  const counts = await pool.query(
    `
    SELECT (SELECT count(*)::int FROM snippets WHERE owner_id = $1) AS snippets,
           (SELECT count(*)::int FROM tags WHERE owner_id = $1) AS tags,
           (SELECT count(*)::int FROM snippet_tags WHERE owner_id = $1) AS links
  `,
    [alice.id],
  );
  assert.deepStrictEqual(counts.rows[0], { snippets: 1, tags: 1, links: 1 });

  const edit = `mutation Edit($id: ID!, $input: UpdateSnippetInput!) {
      updateSnippet(id: $id, input: $input) {
        __typename
        ... on Snippet { ${fields} }
        ... on ValidationError { field reason: code }
      }
    }`;
  const remove = `mutation Remove($id: ID!) { deleteSnippet(id: $id) }`;
  const update = async (cookie, patch) => {
    const res = await send(cookie, edit, { id, input: patch });
    assert.equal(res.errors, undefined, JSON.stringify(res.errors));
    return res.data.updateSnippet;
  };

  assert.equal(
    (await update(b, { title: "Other account" })).reason,
    "NOT_FOUND",
  );
  assert.deepStrictEqual(await send(b, remove, { id }), {
    data: { deleteSnippet: false },
  });
  for (const patch of [
    {},
    { expectedUpdatedAt: saved.updatedAt },
    { title: null },
    { code: null },
    { language: null },
    { filename: "../bad" },
  ]) {
    assert.equal((await update(a1, patch)).reason, "INVALID_INPUT");
  }

  const cleared = await update(a1, {
    description: null,
    expectedUpdatedAt: saved.updatedAt,
  });
  assert.equal(cleared.__typename, "Snippet");
  assert.equal(cleared.description, null);
  assert.equal(cleared.filename, "example.sql");
  assert.equal(cleared.code, input.code);
  assert.deepStrictEqual(cleared.tags, saved.tags);
  assert.ok(Date.parse(cleared.updatedAt) > Date.parse(saved.updatedAt));

  const attempts = await Promise.all(
    ["Draft A", "Draft B"].map((title) =>
      update(a1, { title, expectedUpdatedAt: cleared.updatedAt }),
    ),
  );
  const winner = attempts.find((result) => result.__typename === "Snippet");
  assert.ok(winner);
  assert.equal(
    attempts.filter((result) => result.reason === "CONFLICT").length,
    1,
  );
  const latest = await send(a1, read, { id });
  assert.equal(latest.data.snippet.title, winner.title);
  assert.equal(latest.data.snippet.updatedAt, winner.updatedAt);
  const last = await update(a1, { filename: null });
  assert.equal(last.filename, null);
  assert.equal(last.title, winner.title);

  const unchanged = await update(a1, {
    title: last.title,
    expectedUpdatedAt: last.updatedAt,
  });
  assert.equal(unchanged.updatedAt, last.updatedAt);

  // Seed A → B directly until Phase 5 adds the link mutation. B is Alice’s saved snippet.
  const dependent = await pool.query(
    `
      INSERT INTO snippets (owner_id, title, language, code)
      VALUES ($1, 'Dependent', 'SQL', 'SELECT 2') RETURNING id, updated_at
    `,
    [alice.id],
  );
  const source = dependent.rows[0];
  await pool.query(
    `
      INSERT INTO snippet_dependencies (owner_id, snippet_id, depends_on_id)
      SELECT owner_id, $2, id FROM snippets WHERE owner_id = $1 AND id <> $2
    `,
    [alice.id, source.id],
  );

  assert.deepStrictEqual(await send(a1, remove, { id }), {
    data: { deleteSnippet: true },
  });
  const surviving = await pool.query(
    `
      SELECT updated_at, (SELECT count(*)::int FROM snippet_dependencies WHERE owner_id = $1) AS edges
      FROM snippets WHERE owner_id = $1 AND id = $2
    `,
    [alice.id, source.id],
  );
  assert.equal(surviving.rows[0].edges, 0);
  assert.ok(
    surviving.rows[0].updated_at.getTime() > source.updated_at.getTime(),
  );
  assert.deepStrictEqual(await send(a1, remove, { id }), {
    data: { deleteSnippet: false },
  });
  assert.deepStrictEqual(await send(a1, read, { id }), {
    data: { snippet: null },
  });
  assert.equal((await update(a1, { title: "Gone" })).reason, "NOT_FOUND");
  const remaining = await pool.query(
    `
      SELECT (SELECT count(*)::int FROM snippet_tags WHERE owner_id = $1) AS links,
             (SELECT count(*)::int FROM tags WHERE owner_id = $1) AS tags
    `,
    [alice.id],
  );
  assert.deepStrictEqual(remaining.rows[0], { links: 0, tags: 1 });

  await t.test("reusable tags stay inside one owner's library", async () => {
    const tagFields = "id name snippetCount";
    const set = `mutation ($id: ID!, $names: [String!]!) {
        setSnippetTags(snippetId: $id, tags: $names) {
          __typename
          ... on Snippet { id updatedAt tags { ${tagFields} } }
          ... on ValidationError { code }
        }
      }`;
    const rename = `mutation ($id: ID!, $name: String!) {
        renameTag(id: $id, name: $name) {
          __typename
          ... on Tag { ${tagFields} }
          ... on ValidationError { code }
        }
      }`;
    const drop = "mutation ($id: ID!) { deleteTag(id: $id) }";
    const lookup = `query ($id: ID!) { snippet(id: $id) { id updatedAt tags { ${tagFields} } } }`;
    async function call(cookie, query, variables) {
      const result = await send(cookie, query, variables);
      assert.equal(result.errors, undefined, JSON.stringify(result.errors));
      return result.data;
    }
    async function make(cookie, names) {
      const data = await call(cookie, create, {
        input: { ...input, tags: names },
      });
      assert.equal(data.createSnippet.__typename, "Snippet");
      return data.createSnippet.id;
    }
    const first = await make(a1, [" SQL "]);
    const second = await make(a1, []);
    const other = await make(b, ["sql"]);
    const setTags = async (cookie, id, names) =>
      (await call(cookie, set, { id, names })).setSnippetTags;
    const renameOne = async (cookie, id, name) =>
      (await call(cookie, rename, { id, name })).renameTag;
    const readOne = async (cookie, id) =>
      (await call(cookie, lookup, { id })).snippet;

    const attached = await setTags(a1, second, ["sql", "SQL", "web"]);
    const shared = attached.tags.find((tag) => tag.name === "sql");
    const web = attached.tags.find((tag) => tag.name === "web");
    assert.equal(shared.snippetCount, 2);
    assert.equal(web.snippetCount, 1);
    assert.deepStrictEqual((await readOne(a1, first)).tags, [shared]);
    const bobTag = (await readOne(b, other)).tags[0];
    assert.notEqual(bobTag.id, shared.id);
    assert.equal(bobTag.snippetCount, 1);
    assert.equal(
      (await setTags(a1, second, [" WEB ", "sql"])).updatedAt,
      attached.updatedAt,
    );
    assert.equal((await setTags(b, second, [])).code, "NOT_FOUND");
    assert.equal((await renameOne(b, shared.id, "mine")).code, "NOT_FOUND");
    assert.equal((await call(b, drop, { id: shared.id })).deleteTag, false);
    assert.equal((await setTags(a1, second, [" "])).code, "INVALID_INPUT");
    assert.equal(
      (
        await setTags(
          a1,
          second,
          Array.from({ length: 21 }, (_, i) => String(i)),
        )
      ).code,
      "LIMIT_EXCEEDED",
    );
    assert.equal((await renameOne(a1, shared.id, " WEB ")).code, "CONFLICT");
    const renamed = await renameOne(a1, shared.id, " Database ");
    assert.deepStrictEqual(renamed, {
      __typename: "Tag",
      id: shared.id,
      name: "database",
      snippetCount: 2,
    });
    assert.deepStrictEqual((await setTags(a1, second, [])).tags, []);
    assert.equal((await readOne(a1, first)).tags[0].snippetCount, 1);
    assert.equal((await renameOne(a1, web.id, "web")).snippetCount, 0);

    const before = await readOne(a1, first);
    assert.equal((await call(a1, drop, { id: shared.id })).deleteTag, true);
    assert.equal((await call(a1, drop, { id: shared.id })).deleteTag, false);
    const after = await readOne(a1, first);
    assert.equal(after.id, first);
    assert.deepStrictEqual(after.tags, []);
    assert.ok(Date.parse(after.updatedAt) > Date.parse(before.updatedAt));
    assert.deepStrictEqual((await readOne(b, other)).tags, [bobTag]);
  });

  await runSnippetContract(t, {
    pool,
    createUser,
    signIn,
    send,
    operations: { create, read, edit, remove },
  });

  await testLibrarySearch(t, { pool, createUser, signIn, send, create });
  await testLibraryPagination(t, { pool, createUser, signIn, send });
  await testLibraryBatching(t, { pool, createUser, signIn, send });
  await testDependencyGraph(t, { pool, createUser, signIn, send });

  await testLibraryOperations(t, { createUser, signIn, send, create });

  const viewer = (cookie) => request("/viewer", { cookie });
  const sessions = async (cookie) => {
    const res = await request("/list-sessions", { cookie });
    assert.equal(res.status, 200);
    return res.json();
  };

  assert.deepEqual(await (await viewer(a1)).json(), {
    id: alice.id,
    emailVerified: true,
  });
  assert.deepEqual(await (await viewer(b)).json(), {
    id: bob.id,
    emailVerified: true,
  });
  const aliceSessions = await sessions(a1);
  const bobSessions = await sessions(b);
  assert.equal(aliceSessions.length, 2);
  assert.equal(bobSessions.length, 1);
  assert.ok(aliceSessions.every((s) => s.userId === alice.id));
  assert.ok(bobSessions.every((s) => s.userId === bob.id));

  const denied = await request("/sign-out", {
    cookie: a1,
    body: {},
    requestOrigin: "https://other.test",
  });
  assert.equal(denied.status, 403);
  assert.equal((await viewer(a1)).status, 200);

  const current = await (await request("/get-session", { cookie: a1 })).json();
  const other = aliceSessions.find((s) => s.id !== current.session.id);
  assert.ok(other);
  const revoked = await request("/revoke-session", {
    cookie: a1,
    body: { token: other.token },
  });
  assert.equal(revoked.status, 200);
  assert.equal((await viewer(a2)).status, 401);

  await expectProfile({ origin, cookie: a2 }, null);
  assert.equal((await viewer(a1)).status, 200);
  assert.equal((await viewer(b)).status, 200);

  await pool.query('UPDATE "user" SET email_verified = false WHERE id = $1', [
    bob.id,
  ]);
  assert.equal((await viewer(b)).status, 403);
  assert.equal(
    (await send(b, nodeById, { id })).errors[0].extensions.code,
    "FORBIDDEN",
  );
  assert.equal(
    (await send(b, read, { id })).errors[0].extensions.code,
    "FORBIDDEN",
  );
  await pool.query(
    "UPDATE session SET expires_at = timestamp '2000-01-01 00:00:00' WHERE user_id = $1",
    [alice.id],
  );
  assert.equal((await viewer(a1)).status, 401);
});
