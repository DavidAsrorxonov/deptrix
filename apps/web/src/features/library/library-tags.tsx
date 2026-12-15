"use client";

import { useQuery } from "@apollo/client/react";
import { Button } from "@/components/ui/button";
import { LibraryTagsDocument } from "@/gql/graphql";
import { Retry, useNextPage, useSessionRedirect } from "./library-feedback";

export function LibraryTags({
  selected,
  select,
}: {
  selected: string | null;
  select: (tag: string | null) => void;
}) {
  const { data, loading, error, refetch, fetchMore } = useQuery(
    LibraryTagsDocument,
    {
      variables: { first: 8, after: null },
      fetchPolicy: "network-only",
      refetchWritePolicy: "overwrite",
    },
  );
  const next = useNextPage();
  const redirecting = useSessionRedirect(error, next.error);
  if (redirecting) return <p role="status">Checking your session...</p>;
  if (error)
    return <Retry message="Could not load tags." retry={() => refetch()} />;

  const page = data?.tags;
  if (!page && loading) return <p role="status">Loading tags...</p>;
  if (!page?.edges.length) return null;
  const cursor = page.pageInfo.endCursor;

  return (
    <div
      role="group"
      aria-label="Filter by tag"
      className="flex flex-wrap items-center gap-2"
    >
      <Button
        size={"sm"}
        variant={"outline"}
        aria-pressed={selected === null}
        onClick={() => select(null)}
      >
        All tags
      </Button>
      {page.edges.map(({ node }) => (
        <Button
          key={node.id}
          className="max-w-full"
          size={"sm"}
          variant={"outline"}
          aria-pressed={selected === node.name}
          onClick={() => select(selected === node.name ? null : node.name)}
        >
          <span className="min-w-0 truncate">{node.name}</span>
          <span className="text-muted-foreground">{node.snippetCount}</span>
        </Button>
      ))}

      {page.pageInfo.hasNextPage && cursor && (
        <Button
          size="sm"
          variant="ghost"
          disabled={next.busy}
          onClick={() =>
            void next.load(() => fetchMore({ variables: { after: cursor } }))
          }
        >
          {next.busy ? "Loading…" : "More tags"}
        </Button>
      )}
      {next.error != null && (
        <p role="alert">Could not load the next tags. Try More tags again.</p>
      )}
    </div>
  );
}
