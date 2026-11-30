import { createDatabase, createPool } from "@deptrix/database";
import { env } from "./env.js";

export const pool = createPool(env.DATABASE_URL);
export const db = createDatabase(pool);

pool.on("error", () => {
  console.error("An idle PostgreSQL connection failed");
});
