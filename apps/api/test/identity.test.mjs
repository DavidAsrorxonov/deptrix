import test from "node:test";
import { hashPassword } from "better-auth/crypto";
import { once } from "node:events";
import { randomBytes, randomUUID } from "node:crypto";
import assert from "node:assert";

test("private viewer and session isolation", async (t) => {
  const dbUrl = new URL(process.env.TEST_DATABASE_URL);
  assert.equal(dbUrl.hostname, "127.0.0.1");
  assert.equal(dbUrl.pathname, "/deptrix_ci");

  const origin = "https://deptrix.test";
  const secret = randomBytes(32).toString("hex");
  Object.assign(process.env, {
    DATABASE_URL: dbUrl.href,
    WEB_ORIGIN: origin,
    BETTER_AUTH_URL: origin,
    BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
    PROXY_SHARED_SECRET: secret,
    EMAIL_FROM: "test@example.com",
    RESEND_API_KEY: "unused",
    GITHUB_CLIENT_ID: "unused",
    GITHUB_CLIENT_SECRET: "unused",
    GOOGLE_CLIENT_ID: "unused",
    GOOGLE_CLIENT_SECRET: "unused",
  });

  const { server } = await import("../dist/app.js");
  const { pool } = await import("../dist/database.js");
  const ids = [];
  t.after(async () => {
    try {
      if (server.listening)
        await new Promise((resolve) => server.close(resolve));
      await pool.query('DELETE FROM "user" WHERE id = ANY ($1::text[])', [ids]);
    } finally {
      await pool.end();
    }
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api/auth`;
  function request(path, { cookie, body, requestOrigin = origin } = {}) {
    const headers = new Headers({
      "x-deptrix-proxy-secret": secret,
      origin: requestOrigin,
    });
    if (cookie) headers.set("cookie", cookie);
    if (body) headers.set("content-type", "application/json");
    return fetch(base + path, {
      method: body ? "POST" : "GET",
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  const password = randomBytes(24).toString("hex");
  const passwordHash = await hashPassword(password);
  async function createUser() {
    const id = randomUUID();
    const email = id + "@example.com";
    ids.push(id);
    await pool.query(
      'INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, $2, $3, true)',
      [id, "Test User", email],
    );
    await pool.query(
      "INSERT INTO account (id, account_id, provider_id, user_id, password, updated_at) VALUES ($1, $2, $3, $2, $4, now())",
      [randomUUID(), id, "credential", passwordHash],
    );

    return { id, email };
  }

  async function signIn(user) {
    const res = await request("/sign-in/email", {
      body: { email: user.email, password },
    });
    assert.equal(res.status, 200);
    const cookies = res.headers.getSetCookie();
    const sessionCookie = cookies.find((value) =>
      value.split("=", 1)[0].endsWith("session_token"),
    );
    assert.ok(sessionCookie, "expected a session cookie");
    for (const flag of ["Secure", "HttpOnly", "SameSite=Lax"]) {
      assert.ok(
        sessionCookie.toLowerCase().split(/;\s*/).includes(flag.toLowerCase()),
        flag,
      );
    }
    assert.ok(
      !/(?:^|;)\s*domain=/i.test(sessionCookie),
      "expected a host-only cookie",
    );
    return cookies.map((value) => value.split(";", 1)[0]).join("; ");
  }

  const anonymous = await request("/viewer");
  assert.equal(anonymous.status, 401);
  assert.equal(await anonymous.text(), "");
  assert.equal(anonymous.headers.get("cache-control"), "no-store");
  assert.equal((await fetch(base + "/viewer")).status, 403);

  const alice = await createUser();
  const bob = await createUser();
  const a1 = await signIn(alice);
  const a2 = await signIn(alice);
  const b = await signIn(bob);
  function graph(
    headers = {},
    operation = {
      query: "{ viewer { id name email emailVerified image } }",
    },
  ) {
    return fetch(new URL("/graphql", base), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-deptrix-proxy-secret": secret,
        ...headers,
      },
      body: JSON.stringify(operation),
    });
  }

  async function expectProfile(headers, expected) {
    const res = await graph(headers);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.deepStrictEqual(await res.json(), { data: { viewer: expected } });
  }

  await expectProfile({}, null);
  for (const [cookie, user] of [
    [a1, alice],
    [b, bob],
  ]) {
    await expectProfile(
      { origin, cookie },
      {
        ...user,
        name: "Test User",
        emailVerified: true,
        image: null,
      },
    );
  }
  assert.equal((await graph({ cookie: a1 })).status, 403);
  assert.equal(
    (await graph({ cookie: a1, origin: "https://other.test" })).status,
    403,
  );
  assert.equal((await graph({ "content-type": "text/plain" })).status, 415);
  assert.equal((await graph({ "x-deptrix-proxy-secret": "" })).status, 403);

  const send = async (cookie, query, variables) =>
    (
      await graph(cookie ? { origin, cookie } : {}, { query, variables })
    ).json();

  const fields = "id title code visibility createdAt tags { id name }";
  const create = `mutation ($input: CreateSnippetInput!) {
    createSnippet(input: $input) {
      __typename
      ... on Snippet { ${fields} }
      ... on ValidationError { field reason: code message }
    }
  }`;
  const read = `query ($id: ID!) { snippet(id: $id) { ${fields} } }`;
  const input = {
    title: "  Example  ",
    language: "SQL",
    code: "  SELECT 1;\n",
    tags: [" SQL ", "sql"],
  };
  const created = await send(a1, create, { input });
  assert.equal(created.errors, undefined, JSON.stringify(created.errors));
  const saved = created.data.createSnippet;
  assert.equal(saved.__typename, "Snippet");
  assert.equal(saved.visibility, "PRIVATE");
  assert.equal(saved.title, "Example");
  assert.equal(saved.code, input.code);
  assert.equal(saved.createdAt, new Date(saved.createdAt).toISOString());
  assert.deepStrictEqual(
    saved.tags.map((tag) => tag.name),
    ["sql"],
  );
  const { id } = saved;
  const own = await send(a1, read, { id });
  const { __typename, ...expected } = saved;
  assert.deepStrictEqual(own, { data: { snippet: expected } });
  assert.deepStrictEqual(await send(b, read, { id }), {
    data: { snippet: null },
  });
  assert.equal(
    (await send(a1, read, { id: saved.tags[0].id })).errors[0].extensions.code,
    "BAD_USER_INPUT",
  );
  assert.equal(
    (await send(null, create, { input })).errors[0].extensions.code,
    "UNAUTHENTICATED",
  );

  const rejected = await send(a1, create, {
    input: { ...input, code: " \n", tags: ["unused"] },
  });
  const failure = rejected.data.createSnippet;
  assert.deepStrictEqual(
    [failure.__typename, failure.field, failure.reason],
    ["ValidationError", "code", "INVALID_INPUT"],
  );
  const counts = await pool.query(
    `
    SELECT (SELECT count(*)::int FROM snippets WHERE owner_id = $1) AS snippets,
           (SELECT count(*)::int FROM tags WHERE owner_id = $1) AS tags,
           (SELECT count(*)::int FROM snippet_tags WHERE owner_id = $1) AS links
  `,
    [alice.id],
  );
  assert.deepStrictEqual(counts.rows[0], { snippets: 1, tags: 1, links: 1 });

  const viewer = (cookie) => request("/viewer", { cookie });
  const sessions = async (cookie) => {
    const res = await request("/list-sessions", { cookie });
    assert.equal(res.status, 200);
    return res.json();
  };

  assert.deepEqual(await (await viewer(a1)).json(), {
    id: alice.id,
    emailVerified: true,
  });
  assert.deepEqual(await (await viewer(b)).json(), {
    id: bob.id,
    emailVerified: true,
  });
  const aliceSessions = await sessions(a1);
  const bobSessions = await sessions(b);
  assert.equal(aliceSessions.length, 2);
  assert.equal(bobSessions.length, 1);
  assert.ok(aliceSessions.every((s) => s.userId === alice.id));
  assert.ok(bobSessions.every((s) => s.userId === bob.id));

  const denied = await request("/sign-out", {
    cookie: a1,
    body: {},
    requestOrigin: "https://other.test",
  });
  assert.equal(denied.status, 403);
  assert.equal((await viewer(a1)).status, 200);

  const current = await (await request("/get-session", { cookie: a1 })).json();
  const other = aliceSessions.find((s) => s.id !== current.session.id);
  assert.ok(other);
  const revoked = await request("/revoke-session", {
    cookie: a1,
    body: { token: other.token },
  });
  assert.equal(revoked.status, 200);
  assert.equal((await viewer(a2)).status, 401);

  await expectProfile({ origin, cookie: a2 }, null);
  assert.equal((await viewer(a1)).status, 200);
  assert.equal((await viewer(b)).status, 200);

  await pool.query('UPDATE "user" SET email_verified = false WHERE id = $1', [
    bob.id,
  ]);
  assert.equal((await viewer(b)).status, 403);
  assert.equal(
    (await send(b, read, { id })).errors[0].extensions.code,
    "FORBIDDEN",
  );
  await pool.query(
    "UPDATE session SET expires_at = timestamp '2000-01-01 00:00:00' WHERE user_id = $1",
    [alice.id],
  );
  assert.equal((await viewer(a1)).status, 401);
});
