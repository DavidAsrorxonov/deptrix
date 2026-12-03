import { auth } from "./config.js";

export type Viewer = { id: string; emailVerified: boolean };

export async function resolveViewerProfile(headers: Headers) {
  const session = await auth.api.getSession({
    headers,
    query: { disableCookieCache: true, disableRefresh: true },
  });

  if (!session) return null;
  const { id, name, email, emailVerified, image } = session.user;
  return { id, name, email, emailVerified, image: image ?? null };
}

export async function resolveViewer(headers: Headers): Promise<Viewer | null> {
  const profile = await resolveViewerProfile(headers);
  if (!profile) return null;
  return { id: profile.id, emailVerified: profile.emailVerified };
}
