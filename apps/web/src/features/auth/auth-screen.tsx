"use client";

import Link from "next/link";
import { redirect, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "./client";

const titles = {
  "sign-up": "Create an account",
  "sign-in": "Sign in",
  "verify-email": "Resend verification email",
};

type Mode = keyof typeof titles;

export function AuthScreen({ mode }: { mode: Mode }) {
  const {
    data: session,
    isPending,
    error: sessionError,
    refetch,
  } = authClient.useSession();
  const search = useSearchParams();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function signInWith(provider: "google" | "github") {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await authClient.signIn.social({
        provider,
        callbackURL: "/library",
        errorCallbackURL: "/sign-in?flow=social",
      });
      if (error) setMessage("Could not start provider sign-in. Try again.");
    } catch {
      setMessage("Could not reach Deptrix. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email")).trim();
    const password = String(fields.get("password") ?? "");
    setBusy(true);
    setMessage("");

    try {
      if (mode === "verify-email") {
        const { error } = await authClient.sendVerificationEmail({
          email,
          callbackURL: "/sign-in",
        });
        setMessage(
          error
            ? "Could not send the request. Try again."
            : "If this account needs verification, check your inbox.",
        );
      } else if (mode === "sign-up") {
        const name = String(fields.get("name")).trim();
        const { error } = await authClient.signUp.email({
          name,
          email,
          password,
          callbackURL: "/sign-in",
        });
        setMessage(
          error
            ? "Could not complete sign-up. Check your details or request another verification email."
            : "Check your inbox for a verification link.",
        );
      } else {
        const { error } = await authClient.signIn.email({
          email,
          password,
        });
        if (error) {
          setMessage(
            error.code === "EMAIL_NOT_VERIFIED"
              ? "Verify your email before signing in."
              : "Sign-in failed. Check your email and password.",
          );
        } else {
          await refetch();
        }
      }
    } catch {
      setMessage("Could not reach the service. Try again.");
    } finally {
      setBusy(false);
    }
  }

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
  if (sessionError)
    return (
      <p role="alert">Could not check your session. Refresh to try again.</p>
    );

  if (session?.user.emailVerified) redirect("/library");

  return (
    <main className="mx-auto grid max-w-sm gap-5 p-6">
      {session ? (
        <>
          <h1>Signed in as {session.user.email}</h1>
          <button type="button" disabled={busy} onClick={signOut}>
            Sign out
          </button>
        </>
      ) : (
        <>
          <h1>{titles[mode]}</h1>
          {mode === "sign-in" && search.get("reset") === "success" && (
            <p role="status">
              Password updated. Sign in with your new password.
            </p>
          )}
          {search.has("error") && (
            <p role="alert">
              {search.get("flow") === "social"
                ? "Provider sign-in did not finish. Try again or use your original sign-in method."
                : "Verification failed. Request a fresh link below."}
            </p>
          )}

          <form className="grid gap-3" onSubmit={submit}>
            {mode === "sign-up" && (
              <label>
                Name <input name="name" autoComplete="name" required />
              </label>
            )}
            <label>
              Email{" "}
              <input name="email" type="email" autoComplete="email" required />
            </label>
            {mode !== "verify-email" && (
              <label>
                Password{" "}
                <input
                  name="password"
                  type="password"
                  required
                  minLength={mode === "sign-up" ? 8 : undefined}
                  autoComplete={
                    mode === "sign-up" ? "new-password" : "current-password"
                  }
                />
              </label>
            )}
            <button type="submit" disabled={busy}>
              {titles[mode]}
            </button>
          </form>

          {mode !== "verify-email" && (
            <div className="grid gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => signInWith("github")}
              >
                Continue with GitHub
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => signInWith("google")}
              >
                Continue with Google
              </button>
            </div>
          )}

          <nav aria-label="Account" className="grid gap-2">
            {mode !== "sign-in" && <Link href="/sign-in">Sign in</Link>}
            {mode !== "sign-up" && (
              <Link href="/sign-up">Create an account</Link>
            )}
            {mode !== "verify-email" && (
              <Link href="/verify-email">Resend verification email</Link>
            )}
            {mode === "sign-in" && (
              <Link href="/forgot-password">Forgot password?</Link>
            )}
          </nav>
        </>
      )}
      <p role="status">{message}</p>
    </main>
  );
}
