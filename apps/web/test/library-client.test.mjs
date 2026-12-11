import assert from "node:assert/strict";
import test from "node:test";
import { filter, firstValueFrom } from "rxjs";
import { createLibrarySession } from "../src/features/library/library-client.ts";
import {
  LibrarySnippetsDocument,
  LibraryTagsDocument,
} from "../src/gql/graphql.ts";

function response(
  field,
  ids,
  next = false,
  previous = false,
  total = ids.length,
) {
  const tagging = field === "tags";
  const kind = tagging ? "Tag" : "Snippet";
  const edges = ids.map((id) => ({
    __typename: kind + "Edge",
    cursor: "cursor-" + id,
    node: tagging
      ? { __typename: kind, id, name: id, snippetCount: 1 }
      : {
          __typename: kind,
          id,
          title: id,
          language: "SQL",
          visibility: "PRIVATE",
          updatedAt: "2026-01-01T00:00:00Z",
          tags: [],
        },
  }));
  return Response.json({
    data: {
      [field]: {
        __typename: kind + "Connection",
        edges,
        totalCount: total,
        pageInfo: {
          __typename: "PageInfo",
          startCursor: edges[0]?.cursor ?? null,
          endCursor: edges.at(-1)?.cursor ?? null,
          hasNextPage: next,
          hasPreviousPage: previous,
        },
      },
    },
  });
}

test("fetchMore appends unique IDs and the first page replaces prior pages", async () => {
  for (const [field, query] of [
    ["snippets", LibrarySnippetsDocument],
    ["tags", LibraryTagsDocument],
  ]) {
    const responses = [
      response(field, ["a", "b"], true, false, 3),
      response(field, ["b", "c"], false, true, 3),
      response(field, ["d"]),
    ];
    const requests = [];
    const session = createLibrarySession(async (url, init) => {
      assert.equal(url, "/graphql");
      assert.equal(init.credentials, "same-origin");
      requests.push(JSON.parse(init.body).variables);
      return responses.shift();
    });
    const options =
      field === "snippets"
        ? {
            filter: { tagName: " POSTGRES " },
            sort: { field: "TITLE", direction: "ASC" },
          }
        : { search: " POSTGRES " };
    const variables = { ...options, first: 2, after: null };
    const watch = session.client.watchQuery({
      query,
      variables,
      fetchPolicy: "network-only",
    });
    const sub = watch.subscribe({});
    try {
      await firstValueFrom(
        watch.pipe(filter((value) => value.dataState === "complete")),
      );
      await watch.fetchMore({ variables: { after: "cursor-b" } });
      assert.deepEqual(requests[1], { ...variables, after: "cursor-b" });
      const read = (changes) =>
        session.client.readQuery({
          query,
          variables: { ...variables, ...changes },
        })?.[field];
      const canonical =
        field === "snippets"
          ? { filter: { tagName: "postgres" } }
          : { search: "postgres" };
      const merged = read(canonical);
      assert.deepEqual(
        merged.edges.map((edge) => edge.node.id),
        ["a", "b", "c"],
      );
      assert.equal(merged.pageInfo.startCursor, "cursor-a");
      assert.equal(merged.pageInfo.endCursor, "cursor-c");
      assert.equal(merged.pageInfo.hasPreviousPage, false);
      assert.equal(merged.pageInfo.hasNextPage, false);
      assert.equal(merged.totalCount, 3);
      assert.equal(
        read(
          field === "snippets"
            ? { filter: { search: "new" } }
            : { search: "new" },
        ),
        undefined,
      );
      if (field === "snippets")
        assert.equal(
          read({ sort: { field: "TITLE", direction: "DESC" } }),
          undefined,
        );
      await watch.refetch();
      assert.deepEqual(
        read({}).edges.map((edge) => edge.node.id),
        ["d"],
      );
    } finally {
      sub.unsubscribe();
      await session.dispose();
    }
  }
});

test("a delayed old session cannot populate the new session's cache", async () => {
  let release;
  let started;
  const begun = new Promise((resolve) => {
    started = resolve;
  });
  const oldSession = createLibrarySession((_url, init) => {
    started(init.signal);
    return new Promise((resolve) => {
      release = resolve;
    });
  });
  const request = {
    query: LibrarySnippetsDocument,
    variables: { first: 20, after: null },
  };
  const oldResult = oldSession.client.query(request).catch(() => undefined);
  const signal = await begun;
  const current = createLibrarySession(async () =>
    response("snippets", ["new-owner"]),
  );
  try {
    const disposing = oldSession.dispose();
    assert.equal(signal.aborted, true);
    await current.client.query(request);
    release(response("snippets", ["old-owner"]));
    await Promise.all([disposing, oldResult]);
    const page = current.client.readQuery(request).snippets;
    assert.deepEqual(
      page.edges.map((edge) => edge.node.id),
      ["new-owner"],
    );
    assert.equal(
      current.client.cache.extract()["Snippet:old-owner"],
      undefined,
    );
  } finally {
    await current.dispose();
  }
});

test("a late continuation stays with its original search", async () => {
  const started = Promise.withResolvers();
  const held = Promise.withResolvers();
  const session = createLibrarySession(async (_url, init) => {
    const { variables } = JSON.parse(init.body);
    if (variables.filter.search === "new") return response("snippets", ["new"]);
    if (variables.after == null)
      return response("snippets", ["a"], true, false, 2);
    assert.equal(variables.after, "cursor-a");
    started.resolve();
    return held.promise;
  });
  const options = (search) => ({
    query: LibrarySnippetsDocument,
    variables: { filter: { search }, first: 1, after: null },
  });
  const oldSearch = options("old");
  const newSearch = options("new");
  const watch = session.client.watchQuery({
    ...oldSearch,
    fetchPolicy: "network-only",
  });
  const subscription = watch.subscribe({});
  try {
    await firstValueFrom(
      watch.pipe(filter((value) => value.dataState === "complete")),
    );
    const more = watch.fetchMore({ variables: { after: "cursor-a" } });
    await Promise.race([
      started.promise,
      more.then(() =>
        assert.fail("Expected a pending continuation for the old search"),
      ),
    ]);
    await session.client.query(newSearch);
    held.resolve(response("snippets", ["b"], false, true, 2));
    await more;

    const readIds = (request) =>
      session.client
        .readQuery(request)
        .snippets.edges.map(({ node }) => node.id);
    assert.deepEqual(readIds(newSearch), ["new"]);
    assert.deepEqual(readIds(oldSearch), ["a", "b"]);
  } finally {
    subscription.unsubscribe();
    await session.dispose();
  }
});
