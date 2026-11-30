import { createServer } from "node:http";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./auth/config.js";
import { pool } from "./database.js";
import { env } from "./env.js";

const port = env.PORT;

const handleAuth = toNodeHandler(auth);

const server = createServer(async (request, response) => {
  const pathname = request.url?.split("?", 1)[0];
  if (pathname === "/api/auth" || pathname?.startsWith("/api/auth/")) {
    response.setHeader("Cache-Control", "no-store");
    try {
      await handleAuth(request, response);
    } catch {
      if (!response.headersSent) {
        response.writeHead(500, { "Content-Type": "application/json" });
        response.end(
          JSON.stringify({ error: "Authentication request failed" }),
        );
      } else {
        response.destroy();
      }
    }
    return;
  }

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
