import type { SnippetFilterInput, SnippetSortInput } from "@/gql/graphql";
import { HttpLink, InMemoryCache } from "@apollo/client";
import { ApolloClient, type FieldPolicy, type Reference } from "@apollo/client";

type Edge = { cursor: string; node: Reference };
type Page = {
  edges: readonly Edge[];
  totalCount: number;
  pageInfo: {
    startCursor: string | null;
    endCursor: string | null;
    hasPreviousPage: boolean;
    hasNextPage: boolean;
  };
};

function canonicalTag(value: string) {
  return value.trim().normalize("NFC").toLowerCase().normalize("NFC");
}

export function snippetListKey(
  filter?: SnippetFilterInput | null,
  sort?: SnippetSortInput | null,
) {
  return JSON.stringify([
    filter?.search?.trim() ?? "",
    filter?.tagName == null ? null : canonicalTag(filter.tagName),
    filter?.language ?? null,
    filter?.visibility ?? null,
    sort?.field ?? "UPDATED_AT",
    sort?.direction ?? "DESC",
  ]);
}

const mergePage: NonNullable<FieldPolicy<Page>["merge"]> = (
  existing,
  incoming,
  { args, readField },
) => {
  if (args?.after == null || !existing) return incoming;
  if (args.after !== existing.pageInfo.endCursor) return existing;

  const edges = [...existing.edges];
  const seen = new Set(edges.map(({ node }) => readField<string>("id", node)));
  for (const edge of incoming.edges) {
    const id = readField<string>("id", edge.node);
    if (id !== undefined && !seen.has(id)) {
      seen.add(id);
      edges.push(edge);
    }
  }
  return {
    ...incoming,
    edges,
    pageInfo: {
      ...incoming.pageInfo,
      startCursor:
        existing.pageInfo.startCursor ?? incoming.pageInfo.startCursor,
      endCursor: incoming.pageInfo.endCursor ?? existing.pageInfo.endCursor,
      hasPreviousPage: existing.pageInfo.hasPreviousPage,
    },
  };
};

export function createLibrarySession(transport: typeof fetch = fetch) {
  const lifetime = new AbortController();
  const client = new ApolloClient({
    cache: new InMemoryCache({
      typePolicies: {
        Query: {
          fields: {
            snippets: {
              keyArgs: (args) => snippetListKey(args?.filter, args?.sort),
              merge: mergePage,
            },
            tags: {
              keyArgs: (args) =>
                JSON.stringify([canonicalTag(args?.search ?? "")]),
              merge: mergePage,
            },
          },
        },
      },
    }),
    link: new HttpLink({
      uri: "/graphql",
      credentials: "same-origin",
      fetch: (input, init) =>
        transport(input, {
          ...init,
          cache: "no-store",
          signal: init?.signal
            ? AbortSignal.any([lifetime.signal, init.signal])
            : lifetime.signal,
        }),
    }),
  });

  return {
    client,
    async dispose() {
      lifetime.abort();
      client.stop();
      await client.clearStore();
    },
  };
}
