"use client";

import { CombinedGraphQLErrors } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import { useEffect, useRef, useState } from "react";
import {
  LibrarySnippetsDocument,
  type SnippetFilterInput,
  type SnippetSortInput,
} from "@/gql/graphql";
import { snippetListKey } from "./library-client";

type Options = { filter?: SnippetFilterInput; sort?: SnippetSortInput };

function authDestination(error: unknown) {
  if (!CombinedGraphQLErrors.is(error)) return null;
  for (const item of error.errors) {
    if (item.extensions?.code === "UNAUTHENTICATED") return "/sign-in";
    if (item.extensions?.code === "FORBIDDEN") return "/verify-email";
  }

  return null;
}

export function LibraryResults({ filter, sort }: Options) {
  return (
    <ResultList
      key={snippetListKey(filter, sort)}
      filter={filter}
      sort={sort}
    />
  );
}

function ResultList({ filter, sort }: Options) {
  const { data, loading, error, fetchMore, refetch } = useQuery(
    LibrarySnippetsDocument,
    {
      variables: { filter, sort, first: 20, after: null },
      fetchPolicy: "network-only",
      refetchWritePolicy: "overwrite",
    },
  );
  const inFlight = useRef(false);
  const [moreError, setMoreError] = useState<unknown>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const destination = authDestination(error) ?? authDestination(moreError);
  useEffect(() => {
    if (destination) window.location.replace(destination);
  }, [destination]);

  const page = data?.snippets;
  async function loadMore() {
    if (
      inFlight.current ||
      !page?.pageInfo.hasNextPage ||
      !page.pageInfo.endCursor
    )
      return;
    inFlight.current = true;
    setLoadingMore(true);
    setMoreError(null);
    try {
      await fetchMore({ variables: { after: page.pageInfo.endCursor } });
    } catch (reason) {
      setMoreError(reason);
    } finally {
      inFlight.current = false;
      setLoadingMore(false);
    }
  }

  if (destination) return <p role="status">Checking your session…</p>;
  if (error)
    return (
      <p role="alert">
        Could not load snippets.{" "}
        <button onClick={() => void refetch().catch(() => {})}>Retry</button>
      </p>
    );
  if (loading && !page) return <p role="status">Loading snippets…</p>;
  if (!page?.edges.length) return <p>No snippets found.</p>;
  return (
    <section aria-label="Snippets">
      <p>
        {page.edges.length} of {page.totalCount} snippets
      </p>
      <ul>
        {page.edges.map(({ node }) => (
          <li key={node.id}>{node.title}</li>
        ))}
      </ul>
      {page.pageInfo.hasNextPage && (
        <button type="button" disabled={loadingMore} onClick={loadMore}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      )}
      {moreError != null && (
        <p role="alert">Could not load the next page. Try Load more again.</p>
      )}
    </section>
  );
}
