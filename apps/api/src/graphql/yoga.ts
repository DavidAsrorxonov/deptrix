import { readFileSync } from "node:fs";
import { GraphQLError } from "graphql";
import { createSchema, createYoga } from "graphql-yoga";
import { resolveViewerProfile } from "../auth/session.js";
import type { Resolvers } from "./generated/resolvers.js";
import { createSnippet, deleteSnippet, readSnippet, updateSnippet } from "./snippets.js";
import { dateTime } from "./values.js";

type GraphQLContext = {
  viewer: Awaited<ReturnType<typeof resolveViewerProfile>>;
};

function ownerId({ viewer }: GraphQLContext) {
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
  },
  Mutation: {
    createSnippet: (_parent, { input }, ctx) =>
      createSnippet(ownerId(ctx), input),
    updateSnippet: (_parent, { id, input }, ctx) =>
      updateSnippet(ownerId(ctx), id, input),
    deleteSnippet: (_parent, { id }, ctx) => deleteSnippet(ownerId(ctx), id),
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
  context: async ({ request }): Promise<GraphQLContext> => ({
    viewer: await resolveViewerProfile(request.headers),
  }),
});
