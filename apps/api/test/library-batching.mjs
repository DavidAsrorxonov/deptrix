import assert from "node:assert/strict";

export async function testLibraryBatching(
  t,
  { pool, createUser, signIn, send },
) {
  await t.test(
    "a library page batches tags and skips unselected reads",
    async (t) => {
      const alice = await createUser();
      const cookie = await signIn(alice);
      await pool.query(
        `INSERT INTO snippets (owner_id, title, language, code)
       SELECT $1, lpad(i::text, 2, '0'), 'SQL', 'code-' || i
       FROM generate_series(1, 21) AS n(i)`,
        [alice.id],
      );
      await pool.query(
        `INSERT INTO tags (owner_id, name) VALUES ($1,'shared'), ($1,'unused')`,
        [alice.id],
      );
      await pool.query(
        `INSERT INTO snippet_tags (owner_id, snippet_id, tag_id)
       SELECT s.owner_id, s.id, t.id FROM snippets s JOIN tags t ON t.owner_id = s.owner_id
       WHERE s.owner_id = $1 AND t.name = 'shared' AND s.title <> '20'`,
        [alice.id],
      );

      await pool.query(
        `INSERT INTO snippet_dependencies (owner_id, snippet_id, depends_on_id)
         SELECT s.owner_id, s.id, d.id
         FROM (VALUES ('01','03'), ('02','03'), ('01','02')) AS link(src, dst)
         JOIN snippets s ON s.title = link.src AND s.owner_id = $1
         JOIN snippets d ON d.title = link.dst AND d.owner_id = s.owner_id`,
        [alice.id],
      );

      // Observe statements sent to PostgreSQL. Keep parameters and other requests out of the assertions.
      const statements = [];
      const original = pool.Client.prototype.query;
      t.mock.method(pool.Client.prototype, "query", function (query, ...rest) {
        const sql = typeof query === "string" ? query : query.text;
        if (typeof sql === "string") statements.push(sql.toLowerCase());
        return original.call(this, query, ...rest);
      });
      async function run(query, variables) {
        statements.length = 0;
        const result = await send(cookie, query, variables);
        assert.ifError(result.errors?.[0]);
        return result.data;
      }
      const linkReads = () =>
        statements.filter(
          (s) => s.includes('from "snippet_tags"') && s.includes('join "tags"'),
        ).length;
      const tagCounts = () =>
        statements.filter(
          (s) => s.includes('from "snippet_tags"') && s.includes("group by"),
        ).length;
      const totals = (table) =>
        statements.filter(
          (s) => s.includes("count(") && s.includes('from "' + table + '"'),
        ).length;
      const codeReads = () =>
        statements.filter(
          (s) => s.includes('from "snippets"') && s.includes('"code"'),
        ).length;

      const query = `query($n: Int!, $labels: Boolean!, $counts: Boolean!, $code: Boolean!) {
      snippets(first: $n, sort: { field: TITLE, direction: ASC }) {
        total: totalCount @include(if: $counts)
        again: totalCount @include(if: $counts)
        edges { node { ...Row } }
      }
    }
    fragment Row on Snippet {
      title
      code @include(if: $code)
      labels: tags @include(if: $labels) { name snippetCount @include(if: $counts) }
    }`;
      const meta = await run(query, {
        n: 20,
        labels: false,
        counts: false,
        code: false,
      });
      assert.equal(meta.snippets.edges.length, 20);
      assert.deepEqual(
        [linkReads(), tagCounts(), totals("snippets"), codeReads()],
        [0, 0, 0, 0],
      );

      const pageReads = () =>
        statements.filter((s) => /from "(snippets|tags|snippet_tags)"/.test(s))
          .length;
      for (const n of [1, 20]) {
        const data = await run(query, {
          n,
          labels: true,
          counts: false,
          code: false,
        });
        assert.equal(data.snippets.edges.length, n);
        assert.equal(
          pageReads(),
          2,
          "one page query and one relationship query",
        );
        assert.deepEqual(data.snippets.edges[0].node.labels, [
          { name: "shared" },
        ]);
        assert.deepEqual(
          [linkReads(), tagCounts(), totals("snippets"), codeReads()],
          [1, 0, 0, 0],
        );
      }
      const { snippets } = await run(query, {
        n: 20,
        labels: true,
        counts: true,
        code: true,
      });
      assert.equal(snippets.total, 21);
      assert.equal(snippets.again, 21);
      assert.deepEqual(snippets.edges[0].node.labels, [
        { name: "shared", snippetCount: 20 },
      ]);
      assert.equal(snippets.edges[0].node.code, "code-1");
      assert.deepEqual(snippets.edges[19].node.labels, []);
      assert.deepEqual(
        [linkReads(), tagCounts(), totals("snippets"), codeReads()],
        [1, 1, 1, 1],
      );

      const graphPage = `query ($include: Boolean!) {
        snippets(first: 4, sort: { field: TITLE, direction: ASC }) {
          edges { node {
            id title
            dependencies @include(if: $include) { title }
            dependents @include(if: $include) { title }
          } }
        }
      }`;
      const graphReads = () =>
        statements.filter((sql) => sql.includes('from "snippet_dependencies"'));

      await run(graphPage, { include: false });
      assert.equal(graphReads().length, 0);

      const graph = await run(graphPage, { include: true });
      const nodes = graph.snippets.edges.map(({ node }) => node);
      assert.deepEqual(
        nodes.map((node) => [
          node.title,
          node.dependencies.map((item) => item.title),
          node.dependents.map((item) => item.title),
        ]),
        [
          ["01", ["02", "03"], []],
          ["02", ["03"], ["01"]],
          ["03", [], ["01", "02"]],
          ["04", [], []],
        ],
      );
      assert.equal(
        graphReads().length,
        2,
        "one SQL read per direction for four parents",
      );
      assert.ok(graphReads().every((sql) => !sql.includes('"code"')));

      const otherCookie = await signIn(await createUser());
      const foreign = await send(
        otherCookie,
        `query ($id: ID!) {
        snippet(id: $id) { dependencies { id } dependents { id } }
      }`,
        { id: nodes[0].id },
      );
      assert.deepEqual(foreign, { data: { snippet: null } });

      const updated = await run(
        `mutation ($id: ID!) {
        updateSnippet(id: $id, input: { description: "Graph fixture" }) {
          ... on Snippet { dependencies { title code tags { name } } }
        }
      }`,
        { id: nodes[0].id },
      );
      assert.deepEqual(updated.updateSnippet.dependencies, [
        { title: "02", code: "code-2", tags: [{ name: "shared" }] },
        { title: "03", code: "code-3", tags: [{ name: "shared" }] },
      ]);

      const picker = `query($count: Boolean!) {
      tags(search: "unused", first: 1) {
        totalCount @include(if: $count)
        edges { node { name snippetCount @include(if: $count) } }
      }
    }`;
      await run(picker, { count: false });
      assert.deepEqual([tagCounts(), totals("tags")], [0, 0]);
      const { tags } = await run(picker, { count: true });
      assert.equal(tags.totalCount, 1);
      assert.deepEqual(tags.edges[0].node, { name: "unused", snippetCount: 0 });
      assert.deepEqual([tagCounts(), totals("tags")], [1, 1]);
    },
  );
}
