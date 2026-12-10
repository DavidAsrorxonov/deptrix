import type { CodegenConfig } from "@graphql-codegen/cli";

const config: CodegenConfig = {
  schema: "./packages/graphql/schema.graphql",
  generates: {
    "./apps/web/src/gql/": {
      documents: ["./apps/web/src/features/**/*.graphql"],
      preset: "client",
      presetConfig: {
        fragmentMasking: false,
      },
      config: {
        useTypeImports: true,
        enumsAsTypes: true,
        scalars: { DateTime: { input: "string", output: "string" } },
      },
    },
    "./apps/api/src/graphql/generated/resolvers.ts": {
      plugins: ["typescript", "typescript-resolvers"],
      config: {
        useTypeImports: true,
        enumsAsTypes: true,
        mappers: {
          Tag: "../tags.js#TagView",
          Snippet: "../library-reads.js#SnippetView",
          SnippetConnection: "../library-page.js#SnippetPage",
          TagConnection: "../library-page.js#TagPage",
        },
        scalars: { DateTime: { input: "Date", output: "Date" } },
      },
    },
  },
};

export default config;
