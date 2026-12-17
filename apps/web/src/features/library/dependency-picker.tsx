"use client";

import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DependencyCandidatesDocument,
  type NeighborFragment,
} from "@/gql/graphql";
import { Retry, useNextPage, useSessionRedirect } from "./library-feedback";
import { languages } from "./snippet-languages";

type Props = {
  snippetId: string;
  dependencies: readonly NeighborFragment[];
  busy: boolean;
  onAdd: (item: NeighborFragment) => void;
};

export function DependencyPicker(props: Props) {
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");

  return (
    <div className="grid min-w-0 gap-2">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(draft.trim());
        }}
      >
        <label className="grid min-w-0 flex-1 gap-1">
          Find a dependency
          <input
            type="search"
            className="min-w-0 w-full"
            value={draft}
            placeholder="Search your snippets"
            onChange={(event) => {
              setDraft(Array.from(event.target.value).slice(0, 200).join(""));
              setSearch("");
            }}
          />
        </label>
        <Button
          type="submit"
          variant="outline"
          disabled={!draft.trim() || props.busy}
        >
          Search
        </Button>
      </form>
      {search && <Candidates key={search} {...props} search={search} />}
    </div>
  );
}

function Candidates({
  search,
  snippetId,
  dependencies,
  busy,
  onAdd,
}: Props & {
  search: string;
}) {
  const { data, loading, error, refetch, fetchMore } = useQuery(
    DependencyCandidatesDocument,
    {
      variables: { search, after: null },
      fetchPolicy: "no-cache",
    },
  );
  const next = useNextPage();
  const redirecting = useSessionRedirect(error, next.error);
  if (redirecting) return <p role="status">Checking your session…</p>;
  if (error)
    return (
      <Retry
        message="Could not search your snippets."
        retry={() => refetch()}
      />
    );
  if (loading && !data) return <p role="status">Searching…</p>;

  const page = data?.snippets;
  if (!page) return <p role="alert">Search results are unavailable.</p>;
  const excluded = new Set([snippetId, ...dependencies.map((item) => item.id)]);
  const matches = page.edges.filter(({ node }) => !excluded.has(node.id));
  const { hasNextPage, endCursor } = page.pageInfo;

  return (
    <div className="grid min-w-0 gap-2">
      {matches.length ? (
        <ul aria-label="Matching snippets" className="divide-y divide-border">
          {matches.map(({ node }) => (
            <li
              key={node.id}
              className="flex items-center justify-between gap-3 py-2"
            >
              <div className="min-w-0 wrap-anywhere">
                <p>{node.title}</p>
                <p className="text-xs text-muted-foreground">
                  {[languages[node.language], node.filename]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                disabled={busy}
                aria-label={"Add dependency " + node.title}
                onClick={() => onAdd(node)}
              >
                Add
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status">
          {hasNextPage
            ? "No available matches on this page."
            : "No available matches."}
        </p>
      )}
      {hasNextPage && endCursor && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="justify-self-start"
          disabled={next.busy || busy}
          onClick={() =>
            void next.load(() =>
              fetchMore({
                variables: { after: endCursor },
                updateQuery(previous, { fetchMoreResult }) {
                  const incoming = fetchMoreResult.snippets;
                  const seen = new Set(
                    previous.snippets.edges.map(({ node }) => node.id),
                  );
                  return {
                    ...previous,
                    snippets: {
                      ...incoming,
                      edges: [
                        ...previous.snippets.edges,
                        ...incoming.edges.filter(
                          ({ node }) => !seen.has(node.id),
                        ),
                      ],
                    },
                  };
                },
              }),
            )
          }
        >
          {next.busy ? "Loading…" : "More matches"}
        </Button>
      )}
      {next.error != null && (
        <p role="alert">Could not load more. Try More matches again.</p>
      )}
    </div>
  );
}
