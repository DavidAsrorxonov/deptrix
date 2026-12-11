"use client";

import { redirect } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/features/auth/client";
import Link from "next/link";
import { LibraryProvider } from "@/features/library/library-provider";
import { LibraryWorkspace } from "@/features/library/library-workspace";
import { Button } from "@/components/ui/button";
import { useTheme } from "next-themes";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function LibraryPage() {
  const { data: session, isPending, error, refetch } = authClient.useSession();
  const [busy, setBusy] = useState(false);
  const { theme, setTheme } = useTheme();
  const [message, setMessage] = useState("");

  const themes = [
    { label: "Light", value: "light" },
    { label: "System", value: "system" },
    { label: "Dark", value: "dark" },
  ];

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
    <main className="library mx-auto flex min-h-svh w-full max-w-2xl flex-col gap-5 px-5 py-8 text-sm sm:py-12">
      <h1 className="text-xl font-medium sm:text-2xl">Library</h1>
      <LibraryProvider
        key={JSON.stringify([session.user.id, session.session.id])}
      >
        <LibraryWorkspace />
      </LibraryProvider>
      <footer className="mt-auto grid gap-3 border-t border-border pt-5 text-xs text-muted-foreground">
        <p className="break-all">{session.user.email}</p>
        <div className="flex flex-wrap items-center gap-3">
          <Link className="underline underline-offset-4" href="/settings">
            Manage sessions
          </Link>
          <Button variant="ghost" size="sm" disabled={busy} onClick={signOut}>
            Sign out
          </Button>
          <div className="ml-auto flex items-center gap-2">
            <label htmlFor="library-theme">Theme</label>
            <Select
              items={themes}
              value={theme ?? "system"}
              onValueChange={(value) => {
                if (value != null) setTheme(value);
              }}
            >
              <SelectTrigger id="library-theme" className="w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {themes.map(({ label, value }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        {message && <p role="alert">{message}</p>}
      </footer>
    </main>
  );
}
