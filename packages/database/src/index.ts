import { Pool } from "pg";
import * as authSchema from "./auth-schema.js";
import * as appSchema from "./app-schema.js";
import { drizzle } from "drizzle-orm/node-postgres";

export function createPool(connectionString: string) {
  return new Pool({
    connectionString,
    connectionTimeoutMillis: 5_000,
    query_timeout: 3_000,
  });
}

export { authSchema, appSchema };

export function createDatabase(pool: Pool) {
  return drizzle(pool, { schema: { ...authSchema, ...appSchema } });
}
