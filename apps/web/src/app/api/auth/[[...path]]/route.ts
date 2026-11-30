async function forwardAuth(request: Request): Promise<Response> {
  const headerValues = [
    "accept",
    "content-type",
    "cookie",
    "origin",
    "referer",
    "user-agent",
    "sec-fetch-site",
    "sec-fetch-mode",
    "sec-fetch-dest",
  ];

  const cacheValues = [
    "content-type",
    "location",
    "www-authenticate",
    "retry-after",
  ];

  const incoming = new URL(request.url);
  const origin = process.env.API_INTERNAL_URL;
  const secret = process.env.PROXY_SHARED_SECRET;
  if (
    !origin ||
    !URL.canParse(origin) ||
    !secret ||
    !/^[a-f0-9]{64}$/.test(secret)
  ) {
    throw new Error("Invalid server-side auth proxy settings");
  }

  const target = new URL(origin);
  if (
    !["http:", "https:"].includes(target.protocol) ||
    target.origin !== origin
  ) {
    throw new Error("API_INTERNAL_URL must be an HTTP or HTTPS origin");
  }

  target.pathname = incoming.pathname;
  target.search = incoming.search;

  const headers = new Headers({ "x-deptrix-proxy-secret": secret });
  for (const name of headerValues) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }

  const options: RequestInit & { duplex: "half" } = {
    method: request.method,
    headers,
    body: request.body,
    duplex: "half",
    cache: "no-store",
    redirect: "manual",
    signal: request.signal,
  };

  let upstream: Response;
  try {
    upstream = await fetch(target, options);
  } catch {
    return Response.json(
      { error: "Authentication service unavailable" },
      { status: 502, headers: { "cache-control": "no-store" } },
    );
  }

  const outgoing = new Headers({ "cache-control": "no-store" });
  for (const name of cacheValues) {
    const value = upstream.headers.get(name);
    if (value !== null) outgoing.set(name, value);
  }
  for (const cookie of upstream.headers.getSetCookie()) {
    outgoing.append("set-cookie", cookie);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: outgoing,
  });
}

export { forwardAuth as GET, forwardAuth as POST };
