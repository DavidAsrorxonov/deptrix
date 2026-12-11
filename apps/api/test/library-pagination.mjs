import assert from "node:assert/strict";
import { encodeId } from "../dist/graphql/values.js";

const fields = `edges { cursor node { id } }
  pageInfo { startCursor endCursor hasNextPage hasPreviousPage }
  totalCount`;
const snippets = `query($first: Int, $after: String, $sort: SnippetSortInput, $filter: SnippetFilterInput) {
  page: snippets(first: $first, after: $after, sort: $sort, filter: $filter) { ${fields} }
}`;
const tags = `query($first: Int, $after: String, $search: String) {
  page: tags(first: $first, after: $after, search: $search) { ${fields} }
}`;

export async function testLibraryPagination(
  t,
  { pool, createUser, signIn, send },
) {
  await t.test(
    "snippets and tags paginate within the original library query",
    async () => {
      const owner = await createUser();
      const alice = await signIn(owner);
      const bob = await signIn(await createUser());
      // One statement creates tied timestamps. Mixed case creates tied title keys.
      await pool.query(
        `INSERT INTO snippets (owner_id, title, language, code)
       SELECT $1, CASE WHEN i % 2 = 0 THEN 'Example' ELSE 'example' END, 'SQL', 'select 1'
       FROM generate_series(1, 21) AS n(i)`,
        [owner.id],
      );
      await pool.query(
        `INSERT INTO tags (owner_id, name) VALUES ($1, 'pg-a'), ($1, 'pg-b'), ($1, 'other')`,
        [owner.id],
      );
      async function read(query, vars = {}) {
        const result = await send(alice, query, vars);
        assert.ifError(result.errors?.[0]);
        const page = result.data.page;
        assert.equal(page.pageInfo.startCursor, page.edges[0]?.cursor ?? null);
        assert.equal(
          page.pageInfo.endCursor,
          page.edges.at(-1)?.cursor ?? null,
        );
        return page;
      }
      const ids = (page) => page.edges.map(({ node }) => node.id);
      const initial = await read(snippets);
      assert.equal(initial.edges.length, 20);
      assert.equal(initial.totalCount, 21);
      assert.equal(initial.pageInfo.hasPreviousPage, false);
      assert.equal(initial.pageInfo.hasNextPage, true);

      const { rows: ordered } = await pool.query(
        "SELECT id FROM snippets WHERE owner_id = $1 ORDER BY id ASC",
        [owner.id],
      );
      const ascIds = ordered.map(({ id }) => encodeId("Snippet", id));

      for (const field of ["TITLE", "CREATED_AT", "UPDATED_AT"]) {
        for (const direction of ["ASC", "DESC"]) {
          const sort = { field, direction };
          const all = await read(snippets, { first: 50, sort });
          const expected = direction === "ASC" ? ascIds : [...ascIds].reverse();
          assert.deepEqual(ids(all), expected);
          const first = await read(snippets, { first: 10, sort });
          const next = await read(snippets, {
            first: 12,
            after: first.pageInfo.endCursor,
            sort,
          });
          assert.deepEqual([...ids(first), ...ids(next)], ids(all));
          assert.equal(new Set(ids(all)).size, 21);
          assert.equal(next.totalCount, 21);
          assert.equal(next.pageInfo.hasNextPage, false);
          assert.equal(next.pageInfo.hasPreviousPage, true);
          const end = await read(snippets, {
            after: next.pageInfo.endCursor,
            sort,
          });
          assert.deepEqual(end.edges, []);
          assert.equal(end.totalCount, 21);
          assert.equal(end.pageInfo.hasPreviousPage, true);
          assert.equal(end.pageInfo.hasNextPage, false);
        }
      }

      const firstTag = await read(tags, { first: 1, search: " PG " });
      assert.equal(firstTag.totalCount, 2);
      assert.equal(firstTag.pageInfo.hasNextPage, true);
      const tagCursor = firstTag.pageInfo.endCursor;
      const nextTag = await read(tags, {
        first: 1,
        after: tagCursor,
        search: "pg",
      });
      assert.equal(nextTag.edges.length, 1);
      assert.notEqual(nextTag.edges[0].node.id, firstTag.edges[0].node.id);
      assert.equal(nextTag.totalCount, 2);
      assert.equal(nextTag.pageInfo.hasPreviousPage, true);
      assert.equal(nextTag.pageInfo.hasNextPage, false);

      const after = initial.pageInfo.endCursor;
      const [body, signature] = after.split(".");
      const changed =
        body + "." + (signature[0] === "A" ? "B" : "A") + signature.slice(1);
      for (const [cookie, query, variables] of [
        [bob, snippets, { after }],
        [alice, snippets, { after, filter: { language: "SQL" } }],
        [alice, snippets, { after, sort: { field: "TITLE" } }],
        [alice, snippets, { after, sort: { direction: "ASC" } }],
        [alice, tags, { after }],
        [alice, tags, { after: tagCursor, search: "other" }],
        [alice, snippets, { after: changed }],
        [alice, snippets, { after: "" }],
        [alice, snippets, { first: 0 }],
        [alice, tags, { first: 51 }],
      ]) {
        const result = await send(cookie, query, variables);
        assert.equal(result.errors?.[0]?.extensions.code, "BAD_USER_INPUT");
      }

      // Remove the boundary tag. The next tag still exists, but now has no predecessor.
      await pool.query(
        "DELETE FROM tags WHERE owner_id = $1 AND name = 'pg-a'",
        [owner.id],
      );
      const remaining = await read(tags, { after: tagCursor, search: "pg" });
      assert.deepEqual(ids(remaining), ids(nextTag));
      assert.equal(remaining.totalCount, 1);
      assert.equal(remaining.pageInfo.hasPreviousPage, false);
    },
  );
}
