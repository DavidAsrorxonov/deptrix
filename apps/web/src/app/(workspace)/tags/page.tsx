"use client";

import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LibraryTagsDocument } from "@/gql/graphql";
import {
  Retry,
  useNextPage,
  useSessionRedirect,
} from "@/features/library/library-feedback";
import { TagManagerRow } from "@/features/library/tag-manager-row";

export default function TagsPage() {
  const [message, setMessage] = useState("");
  const { data, loading, error, fetchMore, refetch } = useQuery(
    LibraryTagsDocument,
    {
      variables: { first: 20, after: null },
      fetchPolicy: "network-only",
      refetchWritePolicy: "overwrite",
    },
  );
  const next = useNextPage();
  const redirecting = useSessionRedirect(error, next.error);
  if (redirecting) return <p role="status">Checking your session...</p>;
  if (error)
    return <Retry message="Could not load tags." retry={() => refetch()} />;
  if (loading && !data) return <p role="status">Loading tags...</p>;

  const page = data?.tags;
  const cursor = page?.pageInfo.endCursor;
  return (
    <section aria-label="Your tags" className="grid gap-3">
      {page?.edges.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {page.edges.map(({ node }) => (
            <TagManagerRow key={node.id} tag={node} announce={setMessage} />
          ))}
        </ul>
      ) : (
        <p>Your tag list is empty. Add a tag to a snippet to get started.</p>
      )}
      {page?.pageInfo.hasNextPage && cursor && (
        <Button
          type="button"
          variant="outline"
          disabled={next.busy || loading}
          className="justify-self-start"
          onClick={() =>
            void next.load(() => fetchMore({ variables: { after: cursor } }))
          }
        >
          {next.busy ? "Loading…" : "Load more tags"}
        </Button>
      )}
      {next.error != null && (
        <p role="alert">
          Could not load the next page. Try Load more tags again.
        </p>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
