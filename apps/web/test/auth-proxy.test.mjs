import assert from "node:assert/strict";
import test from "node:test";
import { POST } from "../src/app/api/auth/[[...path]]/route.ts";

test("forwards the request and returns the redirect with both cookies", async (t) => {
  process.env.API_INTERNAL_URL = "http://api.test";
  process.env.PROXY_SHARED_SECRET = "1".repeat(64);
  const cookies = [
    "state=one; Path=/; HttpOnly",
    "session=two; Expires=Wed, 21 Oct 2037 07:28:00 GMT; Path=/; HttpOnly",
  ];
  const location = "https://provider.test/authorize";
  const body = JSON.stringify({ provider: "example" });

  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(String(url), "http://api.test/api/auth/example?flow=login");
    assert.equal(options.method, "POST");
    assert.equal(options.redirect, "manual");
    assert.equal(options.headers.get("content-type"), "application/json");
    assert.equal(options.headers.get("cookie"), "state=one");
    assert.equal(options.headers.get("origin"), "http://web.test");
    assert.equal(options.headers.get("x-deptrix-proxy-secret"), "1".repeat(64));
    assert.equal(options.headers.has("x-forwarded-host"), false);
    assert.equal(await new Response(options.body).text(), body);
    const headers = new Headers({ location });
    for (const cookie of cookies) headers.append("set-cookie", cookie);
    return new Response(null, { status: 302, headers });
  });

  const response = await POST(
    new Request("http://web.test/api/auth/example?flow=login", {
      method: "POST",
      headers: {
        origin: "http://web.test",
        cookie: "state=one",
        "content-type": "application/json",
        "x-deptrix-proxy-secret": "browser-value",
        "x-forwarded-host": "client.test",
      },
      body,
    }),
  );
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), location);
  assert.deepEqual(response.headers.getSetCookie(), cookies);
  assert.equal(response.headers.get("cache-control"), "no-store");
});
