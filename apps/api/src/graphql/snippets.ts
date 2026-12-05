import { appSchema, authSchema } from "@deptrix/database";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { GraphQLError } from "graphql";
import { db } from "../database.js";
import type {
  CreateSnippetInput,
  UpdateSnippetInput,
} from "./generated/resolvers.js";
import { problem, snippetInput, updateInput } from "./snippet-input.js";
import { decodeId, encodeId } from "./values.js";

const { snippets, tags, snippetTags, snippetDependencies } = appSchema;
type SnippetRow = typeof snippets.$inferSelect;
type TagRow = typeof tags.$inferSelect;

const editableFields = ["title", "description", "filename", "language", "code"] as const;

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

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function withOwnerWrite<T>(
  ownerId: string,
  write: (tx: Transaction) => Promise<T>,
): Promise<T> {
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
      return write(tx);
    },
    { isolationLevel: "read committed" },
  );
}

async function loadLabels(tx: Transaction, ownerId: string, id: string) {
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
    .where(and(eq(snippetTags.ownerId, ownerId), eq(snippetTags.snippetId, id)))
    .orderBy(asc(tags.name), asc(tags.id));

  return links.map(({ tag }) => tag);
}

const nextUpdatedAt = sql`greatest(
  date_trunc('milliseconds', clock_timestamp()),
  ${snippets.updatedAt} + interval '1 millisecond'
)`;

export async function readSnippet(ownerId: string, opaqueId: string) {
  const id = decodeId("Snippet", opaqueId);
  return db.transaction(
    async (tx) => {
      const [row] = await tx
        .select()
        .from(snippets)
        .where(and(eq(snippets.ownerId, ownerId), eq(snippets.id, id)));
      if (!row) return null;
      return present(row, await loadLabels(tx, ownerId, id));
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

  return withOwnerWrite(ownerId, async (tx) => {
    if ((await tx.$count(snippets, eq(snippets.ownerId, ownerId))) >= 2000) {
      return problem(
        "LIMIT_EXCEEDED",
        "snippets",
        "Your library has reached 2,000 snippets.",
      );
    }

    let labels: TagRow[] = [];
    if (names.length) {
      const matches = and(eq(tags.ownerId, ownerId), inArray(tags.name, names));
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
  });
}

export async function updateSnippet(
  ownerId: string,
  opaqueId: string,
  input: UpdateSnippetInput,
) {
  const id = decodeId("Snippet", opaqueId);
  const parsed = updateInput.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return problem("INVALID_INPUT", String(issue.path[0]), issue.message);
  }

  const { expectedUpdatedAt, ...patch } = parsed.data;
  if (!editableFields.some((key) => patch[key] !== undefined)) {
    return problem(
      "INVALID_INPUT",
      "input",
      "Include at least one field to edit.",
    );
  }

  return withOwnerWrite(ownerId, async (tx) => {
    const owned = and(eq(snippets.ownerId, ownerId), eq(snippets.id, id));
    const [current] = await tx.select().from(snippets).where(owned);
    if (!current) return problem("NOT_FOUND", "id", "Snippet not found.");

    if (
      expectedUpdatedAt &&
      expectedUpdatedAt.getTime() !== current.updatedAt.getTime()
    ) {
      return problem(
        "CONFLICT",
        "expectedUpdatedAt",
        "This snippet changed. Reload before saving.",
      );
    }

    let row = current;
    const changed = editableFields.some(
      (key) => patch[key] !== undefined && patch[key] !== current[key],
    );
    if (changed) {
      [row] = await tx
        .update(snippets)
        .set({ ...patch, updatedAt: nextUpdatedAt })
        .where(owned)
        .returning();
    }
    return present(row, await loadLabels(tx, ownerId, id));
  });
}

export async function deleteSnippet(ownerId: string, opaqueId: string) {
  const id = decodeId("Snippet", opaqueId);
  return withOwnerWrite(ownerId, async (tx) => {
    const dependents = tx
      .select({ id: snippetDependencies.snippetId })
      .from(snippetDependencies)
      .where(
        and(
          eq(snippetDependencies.ownerId, ownerId),
          eq(snippetDependencies.dependsOnId, id),
        ),
      );

    await tx
      .update(snippets)
      .set({ updatedAt: nextUpdatedAt })
      .where(
        and(eq(snippets.ownerId, ownerId), inArray(snippets.id, dependents)),
      );

    const deleted = await tx
      .delete(snippets)
      .where(and(eq(snippets.ownerId, ownerId), eq(snippets.id, id)))
      .returning({ id: snippets.id });

    return deleted.length === 1;
  });
}
