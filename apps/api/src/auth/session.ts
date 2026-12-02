import { auth } from "./config.js";

export type Viewer = { id: string; emailVerified: boolean };

export async function resolveViewer(headers: Headers): Promise<Viewer | null> {
  const session = await auth.api.getSession({
    headers,
    query: { disableCookieCache: true, disableRefresh: true },
  });

  if (!session) return null;
  return { id: session.user.id, emailVerified: session.user.emailVerified };
}
