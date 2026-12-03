import { readFileSync } from "node:fs";
import { resolveViewerProfile } from "../auth/session.js";
import type { Resolvers } from "./generated/resolvers.js";
import { createSchema, createYoga } from "graphql-yoga";

type GraphQLContext = {
  viewer: Awaited<ReturnType<typeof resolveViewerProfile>>;
};

const typeDefs = readFileSync(
  new URL(import.meta.resolve("@deptrix/graphql/schema.graphql")),
  "utf8",
);

const resolvers = {
  Query: {
    viewer: (_parent, _args, context) => context.viewer,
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
