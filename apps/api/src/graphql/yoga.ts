import { db } from "../database.js";
import {
  makeLibraryReads,
  makeSnippetFields,
  type LibraryReads,
} from "./library-reads.js";
import { readFileSync } from "node:fs";
import { getOperationAST, GraphQLError } from "graphql";
import { createSchema, createYoga, type Plugin } from "graphql-yoga";
import { resolveViewerProfile } from "../auth/session.js";
import type { Resolvers } from "./generated/resolvers.js";
import {
  createSnippet,
  deleteSnippet,
  deleteTag,
  readNode,
  readSnippet,
  renameTag,
  setSnippetTags,
  updateSnippet,
} from "./snippets.js";
import { makeTagCounts } from "./tags.js";
import { dateTime } from "./values.js";
import { searchSnippets, searchTags } from "./library-search.js";
import { changeDependency } from "./dependencies.js";

type GraphQLContext = {
  reads?: LibraryReads;
  mutationFields?: ReturnType<typeof makeSnippetFields>;
  tagCounts: ReturnType<typeof makeTagCounts>;
  viewer: Awaited<ReturnType<typeof resolveViewerProfile>>;
};

function ownerId({ viewer }: Pick<GraphQLContext, "viewer">) {
  if (!viewer) {
    throw new GraphQLError("Sign in to access your library.", {
      extensions: { code: "UNAUTHENTICATED" },
    });
  }
  if (!viewer.emailVerified) {
    throw new GraphQLError("Verify your email to access your library.", {
      extensions: { code: "FORBIDDEN" },
    });
  }
  return viewer.id;
}

function libraryReads(ctx: GraphQLContext) {
  if (ctx.reads) return ctx.reads;
  ownerId(ctx);
  throw new Error("Missing library query transaction.");
}

function snippetFields(ctx: GraphQLContext) {
  if (ctx.reads) return ctx.reads;
  return (ctx.mutationFields ??= makeSnippetFields(db, ownerId(ctx), false));
}

const snapshotPlugin: Plugin<GraphQLContext> = {
  onExecute({ args, context, executeFn, setExecuteFn }) {
    const viewer = context.viewer;
    if (
      !viewer?.emailVerified ||
      getOperationAST(args.document, args.operationName)?.operation !== "query"
    )
      return;

    setExecuteFn((call) =>
      db.transaction(
        async (tx) => {
          const reads = makeLibraryReads(tx, viewer.id);
          return executeFn({
            ...call,
            contextValue: {
              ...call.contextValue,
              reads,
              tagCounts: makeTagCounts(() => viewer.id, tx),
            },
          });
        },
        { isolationLevel: "repeatable read", accessMode: "read only" },
      ),
    );
  },
};

const typeDefs = readFileSync(
  new URL(import.meta.resolve("@deptrix/graphql/schema.graphql")),
  "utf8",
);

const resolvers = {
  DateTime: dateTime,
  Query: {
    viewer: (_parent, _args, ctx) => ctx.viewer,
    snippet: (_parent, { id }, ctx) => readSnippet(libraryReads(ctx), id),
    node: (_parent, { id }, ctx) => readNode(libraryReads(ctx), id),
    snippets: (_parent, args, ctx) => searchSnippets(libraryReads(ctx), args),
    tags: (_parent, args, ctx) => searchTags(libraryReads(ctx), args),
  },
  Node: {
    __resolveType: (result) => result.__typename ?? null,
  },
  Mutation: {
    linkDependency: (_parent, { snippetId, dependsOnId }, ctx) =>
      changeDependency(ownerId(ctx), snippetId, dependsOnId, "link"),
    unlinkDependency: (_parent, { snippetId, dependsOnId }, ctx) =>
      changeDependency(ownerId(ctx), snippetId, dependsOnId, "unlink"),
    setSnippetTags: (_parent, { snippetId, tags }, ctx) =>
      setSnippetTags(ownerId(ctx), snippetId, tags),
    renameTag: (_parent, { id, name }, ctx) =>
      renameTag(ownerId(ctx), id, name),
    deleteTag: (_parent, { id }, ctx) => deleteTag(ownerId(ctx), id),
    createSnippet: (_parent, { input }, ctx) =>
      createSnippet(ownerId(ctx), input),
    updateSnippet: (_parent, { id, input }, ctx) =>
      updateSnippet(ownerId(ctx), id, input),
    deleteSnippet: (_parent, { id }, ctx) => deleteSnippet(ownerId(ctx), id),
  },
  Snippet: {
    tags: (snippet, _args, ctx) =>
      snippet.tags ?? snippetFields(ctx).tagsBySnippet.load(snippet.rowId),
    code: (snippet, _args, ctx) =>
      snippet.code ?? snippetFields(ctx).codeBySnippet.load(snippet.rowId),
    dependencies: (snippet, _args, ctx) =>
      snippetFields(ctx).dependencies.load(snippet.rowId),
    dependents: (snippet, _args, ctx) =>
      snippetFields(ctx).dependents.load(snippet.rowId),
  },
  SnippetConnection: { totalCount: (page) => page.totalCount() },
  TagConnection: { totalCount: (page) => page.totalCount() },
  Tag: {
    snippetCount: (tag, _args, ctx) => ctx.tagCounts.load(tag.rowId),
  },
  RenameTagResult: {
    __resolveType: (result) => result.__typename ?? null,
  },
  LinkDependencyResult: {
    __resolveType: (result) => result.__typename ?? null,
  },
  UnlinkDependencyResult: {
    __resolveType: (result) => result.__typename ?? null,
  },
  SetSnippetTagsResult: {
    __resolveType: (result) => result.__typename ?? null,
  },
  CreateSnippetResult: {
    __resolveType: (result) => result.__typename ?? null,
  },
  UpdateSnippetResult: {
    __resolveType: (result) => result.__typename ?? null,
  },
} satisfies Resolvers<GraphQLContext>;

export const yoga = createYoga({
  schema: createSchema<GraphQLContext>({ typeDefs, resolvers }),
  plugins: [snapshotPlugin],
  graphqlEndpoint: "/graphql",
  graphiql: false,
  cors: false,
  batching: false,
  maskedErrors: { isDev: false },
  context: async ({ request }): Promise<GraphQLContext> => {
    const viewer = await resolveViewerProfile(request.headers);
    return { viewer, tagCounts: makeTagCounts(() => ownerId({ viewer })) };
  },
});
