"use client";

import { useQuery } from "@apollo/client/react";
import { LibrarySnippetDocument } from "@/gql/graphql";
import { Retry, useSessionRedirect } from "./library-feedback";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CopyCodeButton } from "./copy-code-button";
import { DeleteSnippetButton } from "./delete-snippet-button";
import { EditSnippetForm, type SavedSnippet } from "./edit-snippet-form";
import { SnippetTagControls } from "./snippet-tag-controls";
import { SnippetDependencies } from "./snippet-dependencies";

export function SnippetDetail({ id }: { id: string }) {
  const [editing, setEditing] = useState<SavedSnippet | null>(null);
  const { data, loading, error, refetch } = useQuery(LibrarySnippetDocument, {
    variables: { id },
    fetchPolicy: "cache-and-network",
  });
  const redirecting = useSessionRedirect(error);
  if (redirecting) return <p role="status">Checking your session...</p>;

  async function beginEdit() {
    try {
      const fresh = await refetch();
      if (fresh.data?.snippet) setEditing(fresh.data.snippet);
    } catch {
      // The existing query error view offers Retry.
    }
  }

  function closeEditor() {
    setEditing(null);
    void refetch().catch(() => {});
  }

  if (error && !editing)
    return (
      <Retry message="Could not load this snippet." retry={() => refetch()} />
    );

  const snippet = editing ?? data?.snippet;
  if (loading && !snippet) return <p role="status">Loading snippet…</p>;
  if (!snippet)
    return <p role="status">This snippet is no longer available.</p>;

  return (
    <div className="grid min-w-0 gap-2 pb-3">
      {editing ? (
        <EditSnippetForm
          key={editing.id}
          original={editing}
          close={closeEditor}
        />
      ) : (
        <>
          <h2 className="wrap-break-word text-lg font-medium">
            {snippet.title}
          </h2>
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
          <SnippetTagControls
            key={snippet.id}
            snippetId={snippet.id}
            tags={snippet.tags}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={loading}
              onClick={beginEdit}
            >
              Edit
            </Button>
            <CopyCodeButton code={snippet.code} />
            <DeleteSnippetButton id={snippet.id} title={snippet.title} />
          </div>
        </>
      )}
      <SnippetDependencies
        key={"dependencies-" + snippet.id}
        snippetId={snippet.id}
        readOnly={Boolean(editing)}
      />
    </div>
  );
}
