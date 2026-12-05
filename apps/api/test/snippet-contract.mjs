import assert from "node:assert/strict";

export async function runSnippetContract(
  t,
  { pool, createUser, signIn, send, operations },
) {
  const { create, read, edit, remove } = operations;
  const set = `mutation Set($id: ID!, $tags: [String!]!) {
    setSnippetTags(snippetId: $id, tags: $tags) {
      __typename
      ... on Snippet { id updatedAt tags { id name snippetCount } }
      ... on ValidationError { field reason: code }
    }
  }`;
  const inputFor = (tags) => ({
    title: "Contract test",
    language: "SQL",
    code: "  SELECT 1;\n",
    tags,
  });

  async function account() {
    const user = await createUser();
    return { id: user.id, cookie: await signIn(user) };
  }
  async function data(cookie, query, variables) {
    const result = await send(cookie, query, variables);
    assert.equal(result.errors, undefined, JSON.stringify(result.errors));
    return result.data;
  }
  async function save(cookie, tags) {
    return (await data(cookie, create, { input: inputFor(tags) }))
      .createSnippet;
  }
  async function counts(ownerId) {
    const result = await pool.query(
      `
      SELECT (SELECT count(*)::int FROM snippets WHERE owner_id = $1) AS snippets,
             (SELECT count(*)::int FROM tags WHERE owner_id = $1) AS tags,
             (SELECT count(*)::int FROM snippet_tags WHERE owner_id = $1) AS links
    `,
      [ownerId],
    );
    return result.rows[0];
  }
  function expectLimit(result, field) {
    assert.deepEqual(
      [result.__typename, result.reason, result.field],
      ["ValidationError", "LIMIT_EXCEEDED", field],
    );
  }

  await t.test("each account controls its own snippet", async () => {
    const alice = await account();
    const bob = await account();
    for (const [owner, other] of [
      [alice, bob],
      [bob, alice],
    ]) {
      const saved = await save(owner.cookie, ["sql"]);
      assert.equal(saved.__typename, "Snippet");
      const { id } = saved;
      const patch = {
        id,
        input: { title: "Edited", expectedUpdatedAt: saved.updatedAt },
      };
      assert.equal((await data(other.cookie, read, { id })).snippet, null);
      assert.equal(
        (await data(other.cookie, edit, patch)).updateSnippet.reason,
        "NOT_FOUND",
      );
      assert.equal(
        (await data(other.cookie, remove, { id })).deleteSnippet,
        false,
      );
      assert.equal(
        (await data(owner.cookie, edit, patch)).updateSnippet.__typename,
        "Snippet",
      );
      const own = (await data(owner.cookie, read, { id })).snippet;
      assert.equal(own.title, "Edited");
      assert.equal(own.code, inputFor([]).code);
      assert.equal(
        (await data(owner.cookie, remove, { id })).deleteSnippet,
        true,
      );
      assert.equal((await data(owner.cookie, read, { id })).snippet, null);
    }

    await pool.query('UPDATE "user" SET email_verified = false WHERE id = $1', [
      bob.id,
    ]);
    for (const [cookie, code] of [
      [null, "UNAUTHENTICATED"],
      [bob.cookie, "FORBIDDEN"],
    ]) {
      const result = await send(cookie, create, {
        input: inputFor(["forbidden"]),
      });
      assert.equal(result.errors?.[0]?.extensions.code, code);
      assert.equal(result.data, null);
    }
    assert.deepEqual(await counts(bob.id), { snippets: 0, tags: 1, links: 0 });
  });

  await t.test("two creates compete for the last snippet slot", async () => {
    const owner = await account();
    await pool.query(
      `
      INSERT INTO snippets (owner_id, title, language, code)
      SELECT $1, 'Seed ' || n, 'SQL', 'SELECT 1' FROM generate_series(1, 1999) AS n
    `,
      [owner.id],
    );
    const results = await Promise.all([
      save(owner.cookie, ["a"]),
      save(owner.cookie, ["b"]),
    ]);
    assert.deepEqual(results.map((r) => r.__typename).sort(), [
      "Snippet",
      "ValidationError",
    ]);
    expectLimit(
      results.find((r) => r.__typename === "ValidationError"),
      "snippets",
    );
    assert.deepEqual(await counts(owner.id), {
      snippets: 2000,
      tags: 1,
      links: 1,
    });
  });

  await t.test(
    "tag limits count distinct names and allow reuse at capacity",
    async () => {
      const owner = await account();
      await pool.query(
        `
      INSERT INTO tags (owner_id, name)
      SELECT $1, 'seed-' || n FROM generate_series(1, 499) AS n
    `,
        [owner.id],
      );
      const results = await Promise.all([
        save(owner.cookie, ["a"]),
        save(owner.cookie, ["b"]),
      ]);
      assert.deepEqual(results.map((r) => r.__typename).sort(), [
        "Snippet",
        "ValidationError",
      ]);
      expectLimit(
        results.find((r) => r.__typename === "ValidationError"),
        "tags",
      );

      const names = Array.from({ length: 20 }, (_, i) => "seed-" + (i + 1));
      const saved = await save(owner.cookie, [...names, " SEED-1 "]);
      assert.equal(saved.__typename, "Snippet");
      assert.equal(saved.tags.length, 20);
      const replace = async (tags) =>
        (await data(owner.cookie, set, { id: saved.id, tags })).setSnippetTags;
      expectLimit(await replace([...names, "seed-21"]), "tags");
      expectLimit(await replace(["new-at-capacity"]), "tags");
      const current = (await data(owner.cookie, read, { id: saved.id }))
        .snippet;
      assert.deepEqual(current.tags, saved.tags);
      assert.equal(current.updatedAt, saved.updatedAt);
      assert.deepEqual(await counts(owner.id), {
        snippets: 2,
        tags: 500,
        links: 21,
      });
    },
  );

  await t.test("a failed tag link rolls back the entire mutation", async () => {
    const owner = await account();
    const saved = await save(owner.cookie, ["original"]);
    assert.equal(saved.__typename, "Snippet");
    const { id } = saved;
    const before = (await data(owner.cookie, read, { id })).snippet;
    const constraint = "test_link_" + owner.id.replaceAll("-", "");
    const ddl = await pool.query(
      `
      SELECT format('ALTER TABLE snippet_tags ADD CONSTRAINT %I CHECK (owner_id <> %L) NOT VALID',
                    $1::text, $2::text) AS install,
             format('ALTER TABLE snippet_tags DROP CONSTRAINT %I', $1::text) AS uninstall
    `,
      [constraint, owner.id],
    );

    await pool.query(ddl.rows[0].install);
    try {
      for (const [query, variables, field] of [
        [create, { input: inputFor(["new-on-create"]) }, "createSnippet"],
        [set, { id, tags: ["new-on-replace"] }, "setSnippetTags"],
      ]) {
        const result = await send(owner.cookie, query, variables);
        assert.equal(result.data, null);
        assert.deepEqual(
          result.errors?.map((e) => e.path),
          [[field]],
        );
        assert.ok(!JSON.stringify(result.errors).includes(constraint));
        assert.deepEqual(await counts(owner.id), {
          snippets: 1,
          tags: 1,
          links: 1,
        });
        assert.deepEqual(
          (await data(owner.cookie, read, { id })).snippet,
          before,
        );
      }
    } finally {
      await pool.query(ddl.rows[0].uninstall);
    }
    const retried = (
      await data(owner.cookie, set, { id, tags: ["new-on-replace"] })
    ).setSnippetTags;
    assert.equal(retried.__typename, "Snippet");
    assert.deepEqual(
      retried.tags.map(({ name, snippetCount }) => [name, snippetCount]),
      [["new-on-replace", 1]],
    );
  });
}
