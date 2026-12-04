import { appSchema, authSchema } from "@deptrix/database";
import { and, asc, eq, inArray } from "drizzle-orm";
import { GraphQLError } from "graphql";
import { db } from "../database.js";
import type { CreateSnippetInput } from "./generated/resolvers.js";
import { problem, snippetInput } from "./snippet-input.js";
import { decodeId, encodeId } from "./values.js";

const { snippets, tags, snippetTags } = appSchema;
type SnippetRow = typeof snippets.$inferSelect;
type TagRow = typeof tags.$inferSelect;

function present(row: SnippetRow, labels: TagRow[]) {
  return {
    __typename: "Snippet" as const,
    ...row,
    id: encodeId("Snippet", row.id),
    tags: labels.map((tag) => ({
      id: encodeId("Tag", tag.id),
      name: tag.name,
      createdAt: tag.createdAt,
      updatedAt: tag.updated_at,
    })),
  };
}

export async function readSnippet(ownerId: string, opaqueId: string) {
  const id = decodeId("Snippet", opaqueId);
  return db.transaction(
    async (tx) => {
      const [row] = await tx
        .select()
        .from(snippets)
        .where(and(eq(snippets.ownerId, ownerId), eq(snippets.id, id)));
      if (!row) return null;
      const links = await tx
        .select({ tag: tags })
        .from(snippetTags)
        .innerJoin(
          tags,
          and(
            eq(tags.ownerId, snippetTags.ownerId),
            eq(tags.id, snippetTags.tagId),
          ),
        )
        .where(
          and(eq(snippetTags.ownerId, ownerId), eq(snippetTags.snippetId, id)),
        )
        .orderBy(asc(tags.name), asc(tags.id));
      return present(
        row,
        links.map(({ tag }) => tag),
      );
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

export async function createSnippet(
  ownerId: string,
  input: CreateSnippetInput,
) {
  const parsed = snippetInput.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return problem("INVALID_INPUT", String(issue.path[0]), issue.message);
  }
  const { tags: names, ...content } = parsed.data;
  if (names.length > 20)
    return problem("LIMIT_EXCEEDED", "tags", "Use at most 20 distinct tags.");

  return db.transaction(
    async (tx) => {
      const user = authSchema.user;
      const [owner] = await tx
        .select({ verified: user.emailVerified })
        .from(user)
        .where(eq(user.id, ownerId))
        .for("update");
      if (!owner?.verified) {
        throw new GraphQLError("A verified account is required.", {
          extensions: { code: "FORBIDDEN" },
        });
      }

      if ((await tx.$count(snippets, eq(snippets.ownerId, ownerId))) >= 2000) {
        return problem(
          "LIMIT_EXCEEDED",
          "snippets",
          "Your library has reached 2,000 snippets.",
        );
      }

      let labels: TagRow[] = [];
      if (names.length) {
        const matches = and(
          eq(tags.ownerId, ownerId),
          inArray(tags.name, names),
        );
        const loadTags = () =>
          tx
            .select()
            .from(tags)
            .where(matches)
            .orderBy(asc(tags.name), asc(tags.id));
        labels = await loadTags();
        const existing = new Set(labels.map((tag) => tag.name));
        const missing = names.filter((name) => !existing.has(name));
        if (missing.length) {
          const used = await tx.$count(tags, eq(tags.ownerId, ownerId));
          if (used + missing.length > 500) {
            return problem(
              "LIMIT_EXCEEDED",
              "tags",
              "Your library can have at most 500 tags.",
            );
          }
          await tx
            .insert(tags)
            .values(missing.map((name) => ({ ownerId, name })))
            .onConflictDoNothing({ target: [tags.ownerId, tags.name] });
          labels = await loadTags();
        }
      }

      const [row] = await tx
        .insert(snippets)
        .values({ ...content, ownerId })
        .returning();
      if (labels.length) {
        await tx.insert(snippetTags).values(
          labels.map((tag) => ({
            ownerId,
            snippetId: row.id,
            tagId: tag.id,
          })),
        );
      }
      return present(row, labels);
    },
    { isolationLevel: "read committed" },
  );
}
