"use client";
import type { ApolloClient } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { useEffect, useState, type ReactNode } from "react";
import { createLibrarySession } from "./library-client";

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [client, setClient] = useState<ApolloClient | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let session: ReturnType<typeof createLibrarySession> | undefined;
    import("./library-client")
      .then(({ createLibrarySession }) => {
        if (!active) return;
        session = createLibrarySession();
        setClient(session.client);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (session) void session.dispose();
    };
  }, []);

  if (failed)
    return <p role="alert">Could not open the library. Refresh to retry.</p>;
  if (!client) return <p role="status">Opening library...</p>;

  return <ApolloProvider client={client}>{children}</ApolloProvider>;
}
