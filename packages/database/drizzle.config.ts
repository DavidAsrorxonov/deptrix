import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { defineConfig } from "drizzle-kit";

const localEnv = "../../apps/api/.env";
if (existsSync(localEnv)) {
  loadEnvFile(localEnv);
}

const directUrl = process.env.DATABASE_URL_UNPOOLED;

export default defineConfig({
  dialect: "postgresql",
  schema: ["./src/auth-schema.ts", "./src/app-schema.ts"],
  out: "./drizzle",
  ...(directUrl && { dbCredentials: { url: directUrl } }),
});
