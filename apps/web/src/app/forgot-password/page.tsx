"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { authClient } from "@/features/auth/client";

export default function ForgotPasswordPage() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setBusy(true);
    setMessage("");
    try {
      const { error } = await authClient.requestPasswordReset({
        email,
        redirectTo: "/reset-password",
      });
      setMessage(
        error
          ? "Could not submit the request. Try again later."
          : "If there’s an account for that email, check your inbox for a reset link.",
      );
    } catch {
      setMessage("Could not reach Deptrix. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto grid max-w-sm gap-5 p-6">
      <h1>Forgot your password?</h1>
      <form onSubmit={submit} className="grid gap-3">
        <label>
          Email{" "}
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <button type="submit" disabled={busy}>
          Send reset link
        </button>
      </form>
      <p role="status">{message}</p>
      <Link href="/sign-in">Back to sign in</Link>
    </main>
  );
}
