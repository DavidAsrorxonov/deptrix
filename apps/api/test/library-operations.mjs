import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse, print, separateOperations } from "graphql";

const file = new URL(
  "../../web/src/features/library/library.graphql",
  import.meta.url,
);
const operations = separateOperations(parse(readFileSync(file, "utf8")));

export async function testLibraryOperations(
  t,
  { createUser, signIn, send, create },
) {
  await t.test(
    "the web library operations retrieve only the signed-in owner's data",
    async () => {
      const alice = await signIn(await createUser());
      const bob = await signIn(await createUser());

      async function seed(cookie, title, tag, code = "select 1") {
        const result = await send(cookie, create, {
          input: {
            title,
            description: "Connection helper",
            language: "SQL",
            code,
            tags: [tag],
          },
        });
        assert.equal(
          result.data?.createSnippet?.__typename,
          "Snippet",
          JSON.stringify(result),
        );
        return result.data.createSnippet.id;
      }
      async function run(cookie, name, variables) {
        const result = await send(cookie, print(operations[name]), variables);
        assert.equal(result.errors, undefined, JSON.stringify(result.errors));
        return result.data;
      }

      const a = await seed(alice, "Alpha", "postgres", "select 42");
      const b = await seed(alice, "Beta", "postgres");
      await seed(alice, "Other tag", "postgresql");
      await seed(bob, "Another owner", "postgres");
      const variables = {
        filter: { search: "connection", tagName: " POSTGRES " },
        sort: { field: "TITLE", direction: "ASC" },
        first: 1,
      };
      const first = (await run(alice, "LibrarySnippets", variables)).snippets;
      assert.deepEqual(
        first.edges.map(({ node }) => node.id),
        [a],
      );
      assert.equal(first.totalCount, 2);
      assert.equal(first.pageInfo.hasNextPage, true);
      assert.ok(first.pageInfo.endCursor);
      assert.equal(Object.hasOwn(first.edges[0].node, "code"), false);

      const second = (
        await run(alice, "LibrarySnippets", {
          ...variables,
          after: first.pageInfo.endCursor,
        })
      ).snippets;
      assert.deepEqual(
        second.edges.map(({ node }) => node.id),
        [b],
      );
      assert.equal(second.totalCount, 2);
      assert.equal(second.pageInfo.hasNextPage, false);
      assert.equal(second.pageInfo.hasPreviousPage, true);

      const { tags } = await run(alice, "LibraryTags", {
        search: "postg",
        first: 10,
      });
      assert.deepEqual(
        tags.edges.map(({ node }) => [node.name, node.snippetCount]),
        [
          ["postgres", 2],
          ["postgresql", 1],
        ],
      );
      const { snippet } = await run(alice, "LibrarySnippet", { id: a });
      assert.equal(snippet.id, a);
      assert.equal(snippet.code, "select 42");
      assert.deepEqual(
        snippet.tags.map((tag) => tag.name),
        ["postgres"],
      );
      assert.equal((await run(bob, "LibrarySnippet", { id: a })).snippet, null);
    },
  );
}
