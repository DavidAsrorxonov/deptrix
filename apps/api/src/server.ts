import { createServer } from "node:http";
import { createPool } from "@deptrix/database";
import { env } from "./env.js";

const port = env.PORT;

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is missing. What is wrong with you?");
}

const pool = createPool(env.DATABASE_URL);

pool.on("error", () => {
  console.error("An idle PostreSQL connection failed");
});

const server = createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/healthz") {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ status: "Deptrix API is healthy" }));
    return;
  }

  if (request.method === "GET" && request.url === "/readyz") {
    try {
      await pool.query("SELECT 1");
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "Deptrix API is ready" }));
    } catch {
      response.writeHead(503, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "unavailable" }));
    }
    return;
  }

  response.writeHead(404);
  response.end();
});

server.listen(port, () => {
  console.log(`Deptrix API listening on port ${port}`);
});
