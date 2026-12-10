"use client";

import { redirect } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/features/auth/client";
import Link from "next/link";
import { LibraryProvider } from "@/features/library/library-provider";
import { LibraryResults } from "@/features/library/library-results";

export default function LibraryPage() {
  const { data: session, isPending, error, refetch } = authClient.useSession();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function signOut() {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await authClient.signOut();
      if (error) setMessage("Could not sign out. Try again.");
      else await refetch();
    } catch {
      setMessage("Could not reach the service. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (isPending) return <p role="status">Checking your session…</p>;
  if (error)
    return (
      <p role="alert">Could not check your session. Refresh to try again.</p>
    );
  if (!session) redirect("/sign-in");
  if (!session.user.emailVerified) redirect("/verify-email");

  return (
    <main className="mx-auto grid max-w-sm gap-5 p-6">
      <h1>Library</h1>
      <p>Signed in as {session.user.email}</p>
      <LibraryProvider
        key={JSON.stringify([session.user.id, session.session.id])}
      >
        <LibraryResults />
      </LibraryProvider>
      <Link href={"/settings"}>Manage sessions</Link>
      <button type="button" disabled={busy} onClick={signOut}>
        Sign out
      </button>
      <p role="status">{message}</p>
    </main>
  );
}
