"use client";

import { useMutation, useQuery } from "@apollo/client/react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  LinkLibraryDependencyDocument,
  SnippetNeighborsDocument,
  UnlinkLibraryDependencyDocument,
  type NeighborFragment,
} from "@/gql/graphql";
import { DependencyPicker } from "./dependency-picker";
import { Retry, useSessionRedirect } from "./library-feedback";
import { languages } from "./snippet-languages";

const DependencyGraph = dynamic(() => import("./dependency-graph"), {
  ssr: false,
  loading: () => <p role="status">Opening graph...</p>,
});

function NeighborList({
  title,
  items,
  busy,
  onRemove,
}: {
  title: string;
  items: readonly NeighborFragment[];
  busy?: boolean;
  onRemove?: (item: NeighborFragment) => void;
}) {
  return (
    <section aria-label={title} className="grid min-w-0 gap-1">
      <h3 className="font-medium">{title}</h3>
      {items.length ? (
        <ul className="divide-y divide-border">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 py-2"
            >
              <Link
                href={`/library/${encodeURIComponent(item.id)}`}
                className="min-w-0 text-primary underline-offset-4 hover:underline wrap-anywhere"
              >
                {item.title}
                <span className="block text-xs text-muted-foreground">
                  {[languages[item.language], item.filename]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </Link>
              {onRemove && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  aria-label={"Remove dependency " + item.title}
                  onClick={() => onRemove(item)}
                >
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">None</p>
      )}
    </section>
  );
}

export function SnippetDependencies({ snippetId }: { snippetId: string }) {
  const { data, error, loading, refetch } = useQuery(SnippetNeighborsDocument, {
    variables: { id: snippetId },
    fetchPolicy: "network-only",
  });
  const [link, linking] = useMutation(LinkLibraryDependencyDocument);
  const [unlink, unlinking] = useMutation(UnlinkLibraryDependencyDocument);
  const [showGraph, setShowGraph] = useState(false);
  const [problem, setProblem] = useState("");
  const [status, setStatus] = useState("");
  const lock = useRef(false);
  const busy = linking.loading || unlinking.loading;
  const redirecting = useSessionRedirect(error, linking.error, unlinking.error);

  async function change(action: "add" | "remove", item: NeighborFragment) {
    if (lock.current) return;
    lock.current = true;
    setProblem("");
    setStatus("");
    const variables = { snippetId, dependsOnId: item.id };
    try {
      const response =
        action === "add"
          ? await link({ variables })
          : await unlink({ variables });
      const result = response.data?.result;
      if (result?.__typename === "ValidationError") {
        setProblem(result.message);
        return;
      }
      if (result?.__typename !== "Snippet") throw new Error("Missing snippet");
      setStatus((action === "add" ? "Added " : "Removed ") + item.title + ".");
    } catch {
      setProblem(
        "Could not confirm the link change. Refresh to check before retrying.",
      );
    } finally {
      lock.current = false;
    }
  }

  if (redirecting) return <p role="status">Checking your session...</p>;
  if (error)
    return (
      <Retry message="Could not load dependencies." retry={() => refetch()} />
    );
  if (loading && !data) return <p role="status">Loading dependencies...</p>;
  const snippet = data?.snippet;
  if (!snippet)
    return <p role="status">This snippet is no longer available.</p>;

  return (
    <section
      aria-label="Snippet relationships"
      className="grid min-w-0 gap-4 border-t border-border py-3"
    >
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="justify-self-start"
        disabled={busy}
        aria-pressed={showGraph}
        onClick={() => setShowGraph((open) => !open)}
      >
        {showGraph ? "Show links" : "Show graph"}
      </Button>
      {showGraph ? (
        <DependencyGraph key={snippet.id} root={snippet} />
      ) : (
        <>
          <NeighborList
            title="Depends on"
            items={snippet.dependencies}
            busy={busy}
            onRemove={(item) => void change("remove", item)}
          />
          <DependencyPicker
            snippetId={snippetId}
            dependencies={snippet.dependencies}
            busy={busy}
            onAdd={(item) => void change("add", item)}
          />
          {problem && <p role="alert">{problem}</p>}
          <p
            role="status"
            className="text-xs text-muted-foreground wrap-anywhere empty:sr-only"
          >
            {busy ? "Updating dependencies…" : status}
          </p>
          <NeighborList title="Used by" items={snippet.dependents} />
        </>
      )}
    </section>
  );
}
