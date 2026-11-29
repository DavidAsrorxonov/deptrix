import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig({
  files: ["apps/api/src/**/*.ts", "packages/database/src/**/*.ts"],
  extends: [js.configs.recommended, tseslint.configs.recommended],
});
