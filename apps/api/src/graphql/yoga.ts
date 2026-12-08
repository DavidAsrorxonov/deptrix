import { readFileSync } from "node:fs";
import { GraphQLError } from "graphql";
import { createSchema, createYoga } from "graphql-yoga";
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

type GraphQLContext = {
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

const typeDefs = readFileSync(
  new URL(import.meta.resolve("@deptrix/graphql/schema.graphql")),
  "utf8",
);

const resolvers = {
  DateTime: dateTime,
  Query: {
    viewer: (_parent, _args, ctx) => ctx.viewer,
    snippet: (_parent, { id }, ctx) => readSnippet(ownerId(ctx), id),
    node: (_parent, { id }, ctx) => readNode(ownerId(ctx), id),
    snippets: (_parent, args, ctx) => searchSnippets(ownerId(ctx), args),
    tags: (_parent, args, ctx) => searchTags(ownerId(ctx), args),
  },
  Node: {
    __resolveType: (result) => result.__typename ?? null,
  },
  Mutation: {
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
  Tag: {
    snippetCount: (tag, _args, ctx) => ctx.tagCounts.load(tag.rowId),
  },
  RenameTagResult: {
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
