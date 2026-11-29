import { Pool } from "pg";

export function createPool(connectionString: string) {
  return new Pool({
    connectionString,
    connectionTimeoutMillis: 5_000,
    query_timeout: 3_000,
  });
}
