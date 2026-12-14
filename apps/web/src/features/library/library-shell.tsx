"use client";

import { redirect, usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { authClient } from "@/features/auth/client";
import Link from "next/link";
import { LibraryProvider } from "@/features/library/library-provider";
import { LibraryWorkspace } from "@/features/library/library-workspace";
import { Button, buttonVariants } from "@/components/ui/button";
import { useTheme } from "next-themes";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function LibraryShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const onTags = pathname === "/tags";
  const showDetail = pathname.startsWith("/library/");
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
    if (
      !window.dispatchEvent(
        new Event("library-before-sign-out", { cancelable: true }),
      )
    )
      return;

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
    <main
      className={`library mx-auto flex min-h-svh w-full flex-col gap-5 px-5 py-8 text-sm sm:py-12 ${showDetail ? "max-w-6xl" : "max-w-2xl"}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-medium sm:text-2xl">
          {onTags ? "Tags" : "Library"}
        </h1>
        <nav aria-label="Workspace" className="flex items-center gap-3">
          <Link
            href={onTags ? "/library" : "/tags"}
            className="text-primary underline underline-offset-4"
          >
            {onTags ? "Back to library" : "Manage tags"}
          </Link>
          {pathname !== "/library/new" && (
            <Link
              href="/library/new"
              className={buttonVariants({ size: "sm" })}
            >
              New snippet
            </Link>
          )}
        </nav>
      </header>

      <LibraryProvider
        key={JSON.stringify([session.user.id, session.session.id])}
      >
        {onTags ? (
          children
        ) : (
          <div
            className={
              showDetail
                ? "grid items-start gap-6 lg:grid-cols-[minmax(18rem,2fr)_minmax(0,3fr)]"
                : "grid"
            }
          >
            <div className={showDetail ? "hidden min-w-0 lg:block" : "min-w-0"}>
              <LibraryWorkspace />
            </div>
            {showDetail && (
              <section
                aria-label="Snippet workspace"
                className="grid min-w-0 gap-4 lg:border-l lg:border-border lg:pl-6"
              >
                <Link
                  href="/library"
                  className="w-fit text-xs text-primary underline underline-offset-4"
                >
                  Back to results
                </Link>
                {children}
              </section>
            )}
          </div>
        )}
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
