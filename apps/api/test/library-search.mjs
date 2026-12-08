import assert from "node:assert/strict";

export async function testLibrarySearch(
  t,
  { pool, createUser, signIn, send, create },
) {
  await t.test("search and filters apply to one owner's library", async () => {
    const owner = await createUser();
    const alice = await signIn(owner);
    const bob = await signIn(await createUser());
    async function seed(cookie, title, description, code, language, tags) {
      const result = await send(cookie, create, {
        input: { title, description, code, language, tags },
      });
      assert.equal(
        result.data?.createSnippet?.__typename,
        "Snippet",
        JSON.stringify(result),
      );
    }

    await seed(alice, "Alpha", "CONNECTION 75% ready", "select 1", "SQL", [
      "postgres",
      "notes",
    ]);
    await seed(alice, "beta Connection", null, "select 2", "SQL", [
      "postgresql",
    ]);
    await seed(alice, "Gamma", null, "connection_pool\\local", "PYTHON", [
      "postgres",
    ]);
    await seed(bob, "Private connection", null, "select 75%", "SQL", [
      "postgres",
      "bob-only",
    ]);

    // Give creation and update time different, deterministic orders.
    await pool.query(
      `UPDATE snippets SET
         created_at = DATE '2026-01-01' + CASE title WHEN 'Gamma' THEN 0 WHEN 'Alpha' THEN 1 ELSE 2 END,
         updated_at = DATE '2026-02-01' + CASE title WHEN 'Alpha' THEN 2 WHEN 'Gamma' THEN 1 ELSE 0 END
       WHERE owner_id = $1`,
      [owner.id],
    );

    const query = `query($filter: SnippetFilterInput, $sort: SnippetSortInput, $first: Int) {
      snippets(filter: $filter, sort: $sort, first: $first) {
        edges { node { title } }
        totalCount
        pageInfo { hasNextPage startCursor endCursor }
      }
    }`;
    const sort = { field: "TITLE", direction: "ASC" };
    async function page(filter, options = {}) {
      const result = await send(alice, query, { filter, sort, ...options });
      assert.ifError(result.errors?.[0]);
      return result.data.snippets;
    }
    const titles = (page) => page.edges.map(({ node }) => node.title);
    assert.deepEqual(titles(await page({ search: "  conNection " })), [
      "Alpha",
      "beta Connection",
      "Gamma",
    ]);
    assert.deepEqual(
      titles(
        await page({
          search: "connection",
          tagName: " POSTGRES ",
          language: "SQL",
          visibility: "PRIVATE",
        }),
      ),
      ["Alpha"],
    );
    assert.deepEqual(titles(await page({ visibility: "PUBLIC" })), []);
    for (const [search, expected] of [
      ["%", "Alpha"],
      ["_", "Gamma"],
      ["\\", "Gamma"],
    ]) {
      assert.deepEqual(titles(await page({ search })), [expected]);
    }
    assert.deepEqual(titles(await page({}, { sort: undefined })), [
      "Alpha",
      "Gamma",
      "beta Connection",
    ]);
    assert.deepEqual(
      titles(
        await page({}, { sort: { field: "CREATED_AT", direction: "ASC" } }),
      ),
      ["Gamma", "Alpha", "beta Connection"],
    );
    const first = await page({ search: "  " }, { first: 1 });
    assert.deepEqual(titles(first), ["Alpha"]);
    assert.equal(first.totalCount, 3);
    assert.equal(first.pageInfo.hasNextPage, true);
    assert.ok(first.pageInfo.endCursor);
    assert.equal(first.pageInfo.startCursor, first.pageInfo.endCursor);
    const missing = await page({ tagName: "bob-only" });
    assert.deepEqual(missing, {
      edges: [],
      totalCount: 0,
      pageInfo: { hasNextPage: false, startCursor: null, endCursor: null },
    });

    const tagQuery = `query($term: String) {
      tags(search: $term) { edges { node { name } } totalCount }
    }`;
    const result = await send(alice, tagQuery, { term: " POSTG " });
    assert.deepEqual(result.data?.tags, {
      edges: [{ node: { name: "postgres" } }, { node: { name: "postgresql" } }],
      totalCount: 2,
    });
    const bobResult = await send(bob, query, {});
    assert.deepEqual(titles(bobResult.data.snippets), ["Private connection"]);
    const forbidden = await send(null, query, {});
    assert.equal(forbidden.errors?.[0].extensions.code, "UNAUTHENTICATED");
    const invalid = await send(alice, query, {
      filter: { search: "a".repeat(201) },
    });
    assert.equal(invalid.errors?.[0].extensions.code, "BAD_USER_INPUT");
  });
}
