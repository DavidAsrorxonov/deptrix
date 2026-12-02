"use client";

import { authClient } from "@/features/auth/client";
import { Session } from "better-auth";
import Link from "next/link";
import { redirect } from "next/navigation";
import { useState } from "react";

type Sessions = Session[];

function SessionList({ currentId }: { currentId: string }) {
  const [sessions, setSessions] = useState<Sessions | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function load() {
    setBusy(true);
    setMessage("");
    try {
      const { data, error } = await authClient.listSessions();
      if (error) {
        setSessions(null);
        setMessage(
          error.code === "SESSION_NOT_FRESH"
            ? "Sign out and sign back in to manage your sessions."
            : "Could not load sessions. Refresh the page and try again.",
        );
      } else {
        setSessions(data);
      }
    } catch {
      setSessions(null);
      setMessage("Could not reach Deptrix. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(session: Sessions[number]) {
    setBusy(true);
    setMessage("");
    try {
      const { data, error } = await authClient.revokeSession({
        token: session.token,
      });
      if (error || !data?.status) {
        setMessage(
          "Could not revoke the session. Refresh the list and try again.",
        );
      } else {
        setSessions(
          (prev) => prev?.filter((item) => item.id !== session.id) ?? null,
        );
        setMessage("Session revoked.");
      }
    } catch {
      setMessage("Could not reach Deptrix. Refresh the list before retrying.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="grid gap-3" aria-label="Active sessions">
      <button type="button" disabled={busy} onClick={load}>
        {sessions ? "Refresh sessions" : "Show active sessions"}
      </button>
      <ul className="grid gap-4">
        {sessions?.map((item) => (
          <li key={item.id}>
            <p>{item.userAgent || "Unknown browser"}</p>
            <p>Signed in {new Date(item.createdAt).toLocaleString()}</p>
            {item.id === currentId ? (
              <p>This session</p>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => revoke(item)}
              >
                Revoke session
              </button>
            )}
          </li>
        ))}
      </ul>
      <p role="status">{message}</p>
    </section>
  );
}

export default function SettingsPage() {
  const { data, error, isPending } = authClient.useSession();
  if (isPending) return <p role="status">Checking your session…</p>;
  if (error)
    return (
      <p role="alert">Could not load your account. Refresh to try again.</p>
    );
  if (!data) redirect("/sign-in");

  return (
    <main className="mx-auto grid max-w-xl gap-5 p-6">
      <h1>Account settings</h1>
      <p>{data.user.email}</p>
      <SessionList key={data.session.id} currentId={data.session.id} />
      <Link href="/library">Back to library</Link>
    </main>
  );
}
