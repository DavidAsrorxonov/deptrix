import type { ApolloClient } from "@apollo/client";
import { SnippetNeighborsDocument } from "@/gql/graphql";

export async function refreshDependency(
  client: ApolloClient,
  sourceId: string,
  targetId: string,
  timestampChanged: boolean,
) {
  const reads: Promise<unknown>[] = [
    client
      .query({
        query: SnippetNeighborsDocument,
        variables: { id: targetId },
        fetchPolicy: "network-only",
        context: { queryDeduplication: false },
      })
      .then(({ data }) => {
        if (!data?.snippet) throw new Error("Missing dependency target");
      }),
  ];

  for (const query of client.getObservableQueries("active")) {
    if (
      query.queryName === "LibrarySnippet" &&
      query.variables.id === sourceId
    ) {
      reads.push(query.refetch());
    }
    if (query.queryName === "LibrarySnippets" && timestampChanged) {
      const field = query.variables.sort?.field ?? "UPDATED_AT";
      if (field === "UPDATED_AT") reads.push(query.refetch());
    }
  }

  const results = await Promise.allSettled(reads);
  return results.flatMap((result): unknown[] =>
    result.status === "rejected" ? [result.reason] : [],
  );
}
