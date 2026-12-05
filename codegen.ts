import type { CodegenConfig } from "@graphql-codegen/cli";

const config: CodegenConfig = {
  schema: "./packages/graphql/schema.graphql",
  generates: {
    "./apps/api/src/graphql/generated/resolvers.ts": {
      plugins: ["typescript", "typescript-resolvers"],
      config: {
        useTypeImports: true,
        enumsAsTypes: true,
        mappers: { Tag: "../tags.js#TagView" },
        scalars: { DateTime: { input: "Date", output: "Date" } },
      },
    },
  },
};

export default config;
