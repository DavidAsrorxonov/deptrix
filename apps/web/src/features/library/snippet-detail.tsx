"use client";

import { useQuery } from "@apollo/client/react";
import { LibrarySnippetDocument } from "@/gql/graphql";
import { Retry, useSessionRedirect } from "./library-feedback";

export function SnippetDetail({ id }: { id: string }) {
  const { data, loading, error, refetch } = useQuery(LibrarySnippetDocument, {
    variables: { id },
    fetchPolicy: "cache-and-network",
  });
  const redirecting = useSessionRedirect(error);
  if (redirecting) return <p role="status">Checking your session...</p>;
  if (error)
    return (
      <Retry message="Could not load this snippet." retry={() => refetch()} />
    );

  if (loading && !data) return <p role="status">Loading snippet...</p>;
  const snippet = data?.snippet;
  if (!snippet)
    return <p role="status">This snippet is no longer available.</p>;

  return (
    <div className="grid min-w-0 gap-2 pb-3">
      <h2 className="wrap-break-word text-lg font-medium">{snippet.title}</h2>
      {snippet.description && (
        <p className="whitespace-pre-wrap wrap-break-word">
          {snippet.description}
        </p>
      )}
      {snippet.filename && (
        <p className="break-all text-xs text-muted-foreground">
          {snippet.filename}
        </p>
      )}

      <pre
        tabIndex={0}
        aria-label={snippet.title + " source code"}
        className="max-h-96 overflow-auto rounded-md bg-muted p-3 text-xs leading-5"
      >
        <code>{snippet.code}</code>
      </pre>
    </div>
  );
}
