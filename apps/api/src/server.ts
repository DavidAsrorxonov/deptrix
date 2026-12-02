import { createServer } from "node:http";
import { toNodeHandler, fromNodeHeaders } from "better-auth/node";
import { auth } from "./auth/config.js";
import { pool } from "./database.js";
import { env } from "./env.js";
import { timingSafeEqual } from "node:crypto";
import { resolveViewer } from "./auth/session.js";

const port = env.PORT;

const handleAuth = toNodeHandler(auth);

const proxySecret = Buffer.from(env.PROXY_SHARED_SECRET);

function isTrustedProxy(value: string | string[] | undefined): boolean {
  if (typeof value !== "string") return false;
  const received = Buffer.from(value);
  return (
    received.length === proxySecret.length &&
    timingSafeEqual(received, proxySecret)
  );
}

const server = createServer(async (request, response) => {
  const pathname = request.url?.split("?", 1)[0];
  if (pathname === "/api/auth" || pathname?.startsWith("/api/auth/")) {
    response.setHeader("Cache-Control", "no-store");
    if (!isTrustedProxy(request.headers["x-deptrix-proxy-secret"])) {
      response.writeHead(403);
      response.end();
      return;
    }
    try {
      if (pathname === "/api/auth/viewer") {
        if (request.method !== "GET") {
          response.writeHead(405, { Allow: "GET" });
          response.end();
          return;
        }

        const viewer = await resolveViewer(fromNodeHeaders(request.headers));
        if (!viewer || !viewer.emailVerified) {
          response.writeHead(viewer ? 403 : 401);
          response.end();
          return;
        }

        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify(viewer));
        return;
      }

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
