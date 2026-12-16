import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { encodeId } from "../dist/graphql/values.js";

const snippetId = (uuid) => encodeId("Snippet", uuid);

export async function testDependencyGraph(
  t,
  { pool, createUser, signIn, send },
) {
  async function library(size) {
    const owner = await createUser();
    const cookie = await signIn(owner);
    const ids = Array.from({ length: size }, () => randomUUID());
    await pool.query(
      `INSERT INTO snippets (owner_id, id, title, language, code)
       SELECT $1, id, 'Graph ' || n, 'SQL', 'SELECT 1'
       FROM unnest($2::uuid[]) WITH ORDINALITY AS seed(id, n)`,
      [owner.id, ids],
    );

    async function request(query, variables) {
      const result = await send(cookie, query, variables);
      assert.equal(result.errors, undefined, JSON.stringify(result.errors));
      return result.data;
    }

    async function change(action, source, target) {
      const data = await request(
        `mutation ($from: ID!, $to: ID!) {
          result: ${action}(snippetId: $from, dependsOnId: $to) {
            __typename
            ... on Snippet { id updatedAt }
            ... on ValidationError { code field }
          }
        }`,
        { from: snippetId(source), to: snippetId(target) },
      );
      return data.result;
    }

    async function read(id) {
      const data = await request(
        `query ($id: ID!) {
          snippet(id: $id) {
            updatedAt
            dependencies { id }
            dependents { id }
          }
        }`,
        { id: snippetId(id) },
      );
      return data.snippet;
    }

    async function remove(id) {
      const data = await request(
        `mutation ($id: ID!) { deleteSnippet(id: $id) }`,
        { id: snippetId(id) },
      );
      assert.equal(data.deleteSnippet, true);
    }

    async function savedEdges() {
      const { rows } = await pool.query(
        `SELECT snippet_id, depends_on_id FROM snippet_dependencies WHERE owner_id = $1`,
        [owner.id],
      );
      return rows.map((row) => [row.snippet_id, row.depends_on_id]);
    }

    return {
      ownerId: owner.id,
      ids,
      read,
      remove,
      savedEdges,
      link: (from, to) => change("linkDependency", from, to),
      unlink: (from, to) => change("unlinkDependency", from, to),
    };
  }

  function expectError(result, code, field) {
    assert.deepEqual(result, { __typename: "ValidationError", code, field });
  }

  await t.test(
    "links stay private and repeated writes preserve timestamps",
    async () => {
      const alice = await library(3);
      const bob = await library(1);
      const [a, b, c] = alice.ids;
      const [other] = bob.ids;
      const beforeA = await alice.read(a);
      const beforeB = await alice.read(b);
      const added = await alice.link(a, b);
      assert.equal(added.id, snippetId(a));
      assert.ok(Date.parse(added.updatedAt) > Date.parse(beforeA.updatedAt));
      assert.deepEqual(await alice.link(a, b), added);
      assert.deepEqual((await alice.read(a)).dependencies, [
        { id: snippetId(b) },
      ]);
      assert.deepEqual(await alice.read(b), {
        ...beforeB,
        dependents: [{ id: snippetId(a) }],
      });

      assert.equal((await alice.link(b, c)).__typename, "Snippet");
      expectError(await alice.link(a, a), "SELF_DEPENDENCY", "dependsOnId");
      expectError(await alice.link(c, a), "CIRCULAR_DEPENDENCY", "dependsOnId");
      for (const change of [alice.link, alice.unlink]) {
        expectError(await change(other, a), "NOT_FOUND", "snippetId");
        expectError(await change(a, other), "NOT_FOUND", "dependsOnId");
      }
      expectError(await bob.unlink(a, b), "NOT_FOUND", "snippetId");
      assert.equal(await bob.read(a), null);
      assert.deepEqual(await bob.savedEdges(), []);
      await assert.rejects(
        pool.query(
          `INSERT INTO snippet_dependencies (owner_id, snippet_id, depends_on_id)
         VALUES ($1, $2, $3)`,
          [alice.ownerId, a, other],
        ),
        { code: "23503", constraint: "snippet_dependencies_target_fk" },
      );
      assert.equal((await alice.read(a)).updatedAt, added.updatedAt);

      const removed = await alice.unlink(a, b);
      assert.ok(Date.parse(removed.updatedAt) > Date.parse(added.updatedAt));
      assert.deepEqual(await alice.unlink(a, b), removed);
      assert.deepEqual((await alice.read(a)).dependencies, []);
      assert.deepEqual((await alice.read(b)).dependents, []);
      assert.deepEqual(await alice.savedEdges(), [[b, c]]);
    },
  );

  for (const field of ["dependencies", "dependents"]) {
    await t.test(
      `only one writer gets the 50th slot for ${field}`,
      async () => {
        const graph = await library(52);
        const [center, first, second, ...others] = graph.ids;
        const pair = (id) =>
          field === "dependencies" ? [center, id] : [id, center];
        const seed = others.map(pair);
        await pool.query(
          `INSERT INTO snippet_dependencies (owner_id, snippet_id, depends_on_id)
         SELECT $1, src, dst FROM unnest($2::uuid[], $3::uuid[]) AS links(src, dst)`,
          [graph.ownerId, seed.map(([src]) => src), seed.map(([, dst]) => dst)],
        );

        const choices = [pair(first), pair(second)];
        const results = await Promise.all(
          choices.map(([src, dst]) => graph.link(src, dst)),
        );
        const winner = results.findIndex(
          (item) => item.__typename === "Snippet",
        );
        assert.ok(winner >= 0);
        expectError(results[1 - winner], "LIMIT_EXCEEDED", field);
        const [src, dst] = choices[winner];
        assert.deepEqual(await graph.link(src, dst), results[winner]);
        assert.equal((await graph.read(center))[field].length, 50);
        assert.deepEqual(
          new Set(await graph.savedEdges()),
          new Set([...seed, choices[winner]]),
        );
      },
    );
  }

  await t.test("deleting a helper updates every surviving source", async () => {
    const graph = await library(4);
    const [a, b, c, d] = graph.ids;
    for (const [src, dst] of [
      [a, b],
      [d, b],
      [b, c],
    ]) {
      assert.equal((await graph.link(src, dst)).__typename, "Snippet");
    }
    const beforeA = await graph.read(a);
    const beforeD = await graph.read(d);
    const beforeC = await graph.read(c);
    await graph.remove(b);
    assert.equal(await graph.read(b), null);
    assert.deepEqual(await graph.savedEdges(), []);
    for (const [id, before] of [
      [a, beforeA],
      [d, beforeD],
    ]) {
      const after = await graph.read(id);
      assert.deepEqual(after.dependencies, []);
      assert.ok(Date.parse(after.updatedAt) > Date.parse(before.updatedAt));
    }
    assert.deepEqual(await graph.read(c), { ...beforeC, dependents: [] });
    expectError(await graph.link(a, b), "NOT_FOUND", "dependsOnId");
  });

  for (const size of [2, 3]) {
    await t.test(
      `concurrent links cannot close a ${size}-node cycle`,
      async () => {
        const graph = await library(size);
        const links = graph.ids.map((id, index) => [
          id,
          graph.ids[(index + 1) % size],
        ]);
        const results = await Promise.all(
          links.map(([src, dst]) => graph.link(src, dst)),
        );
        const accepted = links.filter(
          (_, index) => results[index].__typename === "Snippet",
        );
        assert.equal(accepted.length, size - 1);
        const rejected = results.find(
          (item) => item.__typename === "ValidationError",
        );
        expectError(rejected, "CIRCULAR_DEPENDENCY", "dependsOnId");
        assert.deepEqual(new Set(await graph.savedEdges()), new Set(accepted));
      },
    );
  }
}
