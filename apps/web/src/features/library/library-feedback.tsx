"use client";

import { CombinedGraphQLErrors } from "@apollo/client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export function useSessionRedirect(...errors: unknown[]) {
  let destination: string | undefined;

  for (const error of errors) {
    if (!CombinedGraphQLErrors.is(error)) continue;
    for (const item of error.errors) {
      if (item.extensions?.code === "UNAUTHENTICATED") destination = "/sign-in";
      if (item.extensions?.code === "FORBIDDEN") destination = "/verify-email";
    }
  }
  useEffect(() => {
    if (destination) window.location.replace(destination);
  }, [destination]);

  return Boolean(destination);
}

export function useNextPage() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function load(request: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await request();
    } catch (reason) {
      setError(reason);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, error, load };
}

export function Retry({
  message,
  retry,
}: {
  message: string;
  retry: () => Promise<unknown>;
}) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
      {message}

      <Button
        type="button"
        size={"sm"}
        variant={"outline"}
        onClick={() => void retry().catch(() => {})}
      >
        Retry
      </Button>
    </div>
  );
}
