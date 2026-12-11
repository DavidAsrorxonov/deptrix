"use client";

import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  LibrarySnippetsDocument,
  type SnippetFilterInput,
  type SnippetSortInput,
} from "@/gql/graphql";
import { snippetListKey } from "./library-client";
import { Retry, useNextPage, useSessionRedirect } from "./library-feedback";
import { SnippetDetail } from "./snippet-detail";

type Options = {
  filter: SnippetFilterInput;
  sort: SnippetSortInput;
  clearFilters: () => void;
};

export function LibraryResults(props: Options) {
  return (
    <ResultList key={snippetListKey(props.filter, props.sort)} {...props} />
  );
}

function ResultList({ filter, sort, clearFilters }: Options) {
  const [open, setOpen] = useState<string | null>(null);
  const { data, loading, error, fetchMore, refetch } = useQuery(
    LibrarySnippetsDocument,
    {
      variables: { filter, sort, first: 20, after: null },
      fetchPolicy: "network-only",
      refetchWritePolicy: "overwrite",
    },
  );
  const next = useNextPage();
  const redirecting = useSessionRedirect(error, next.error);
  if (redirecting) return <p role="status">Checking your session…</p>;
  if (error)
    return <Retry message="Could not load snippets." retry={() => refetch()} />;
  const page = data?.snippets;
  if (loading && !page)
    return (
      <div role="status" className="grid gap-3">
        <span className="sr-only">Loading snippets…</span>
        {[1, 2, 3].map((n) => (
          <Skeleton key={n} aria-hidden="true" className="h-10 w-full" />
        ))}
      </div>
    );
  if (!page?.edges.length) {
    const filtered = Boolean(
      filter.search || filter.tagName || filter.language || filter.visibility,
    );
    return (
      <div className="grid justify-items-start gap-3 border-t border-border py-5">
        <p role="status">
          {filtered
            ? "No snippets match these filters."
            : "Your library is empty."}
        </p>
        {filtered && (
          <Button size="sm" onClick={clearFilters}>
            Clear filters
          </Button>
        )}
      </div>
    );
  }
  const cursor = page.pageInfo.endCursor;
  return (
    <section aria-label="Snippets" className="min-w-0">
      <p role="status" className="mb-2 text-xs text-muted-foreground">
        {page.edges.length} of {page.totalCount} snippets
      </p>
      <ul className="divide-y divide-border border-y border-border">
        {page.edges.map(({ node }) => {
          const expanded = open === node.id;
          return (
            <li key={node.id} className="min-w-0">
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={expanded ? "open-snippet-detail" : undefined}
                onClick={() => setOpen(expanded ? null : node.id)}
                className="group grid w-full gap-1 py-3 text-left"
              >
                <span className="wrap-break-word font-medium underline-offset-4 group-hover:underline">
                  {node.title}
                </span>
                <span className="wrap-break-word text-xs text-muted-foreground">
                  {[
                    node.language,
                    node.visibility,
                    ...node.tags.map((t) => "#" + t.name),
                  ].join(" · ")}
                </span>
              </button>
              {expanded && (
                <div id="open-snippet-detail">
                  <SnippetDetail id={node.id} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {page.pageInfo.hasNextPage && cursor && (
        <Button
          className="mt-4"
          disabled={next.busy}
          onClick={() =>
            void next.load(() => fetchMore({ variables: { after: cursor } }))
          }
        >
          {next.busy ? "Loading…" : "Load more"}
        </Button>
      )}
      {next.error != null && (
        <p role="alert">Could not load more snippets. Try Load more again.</p>
      )}
    </section>
  );
}
