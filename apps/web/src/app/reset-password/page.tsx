"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { authClient } from "@/features/auth/client";

function ResetPasswordForm() {
  const search = useSearchParams();
  const router = useRouter();
  const token = search.get("token");
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const fields = new FormData(event.currentTarget);
    const newPassword = String(fields.get("password"));
    if (newPassword !== fields.get("confirm")) {
      setMessage("The passwords must match.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const { error } = await authClient.resetPassword({ token, newPassword });
      if (error?.code === "INVALID_TOKEN") setInvalid(true);
      else if (error)
        setMessage(
          "Could not reset the password. Check the password and try again.",
        );
      else router.replace("/sign-in?reset=success");
    } catch {
      setMessage("Could not reach Deptrix. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!token || invalid || search.has("error")) {
    return (
      <main className="mx-auto grid max-w-sm gap-5 p-6">
        <h1>This reset link is invalid or has expired</h1>
        <Link href="/forgot-password">Request a new link</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto grid max-w-sm gap-5 p-6">
      <h1>Choose a new password</h1>
      <form onSubmit={submit} className="grid gap-3">
        <label>
          New password{" "}
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
          />
        </label>
        <label>
          Confirm password{" "}
          <input
            name="confirm"
            type="password"
            autoComplete="new-password"
            required
          />
        </label>
        <button type="submit" disabled={busy}>
          Save new password
        </button>
      </form>
      <p role="status">{message}</p>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<p role="status">Opening reset link…</p>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
