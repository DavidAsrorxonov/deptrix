import { appSchema, authSchema } from "@deptrix/database";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { GraphQLError } from "graphql";
import { db } from "../database.js";
import type {
  CreateSnippetInput,
  UpdateSnippetInput,
} from "./generated/resolvers.js";
import {
  problem,
  snippetInput,
  tagName,
  tagNames,
  updateInput,
} from "./snippet-input.js";
import {
  addLinks,
  presentTag,
  readTagById,
  resolveLabels,
  type TagRow,
  type Transaction,
} from "./tags.js";
import { decodeId, decodeNodeId, encodeId } from "./values.js";

const { snippets, tags, snippetTags, snippetDependencies } = appSchema;
type SnippetRow = typeof snippets.$inferSelect;

const editableFields = [
  "title",
  "description",
  "filename",
  "language",
  "code",
] as const;

export function present(row: SnippetRow, labels: TagRow[]) {
  return {
    __typename: "Snippet" as const,
    ...row,
    id: encodeId("Snippet", row.id),
    tags: labels.map(presentTag),
  };
}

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

export async function loadLabels(tx: Transaction, ownerId: string, id: string) {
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

async function readSnippetById(ownerId: string, id: string) {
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

export async function readSnippet(ownerId: string, opaqueId: string) {
  return readSnippetById(ownerId, decodeId("Snippet", opaqueId));
}

export function readNode(ownerId: string, opaqueId: string) {
  const { kind, uuid } = decodeNodeId(opaqueId);
  switch (kind) {
    case "Snippet":
      return readSnippetById(ownerId, uuid);
    case "Tag":
      return readTagById(ownerId, uuid);
  }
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
  return withOwnerWrite(ownerId, async (tx) => {
    if ((await tx.$count(snippets, eq(snippets.ownerId, ownerId))) >= 2000) {
      return problem(
        "LIMIT_EXCEEDED",
        "snippets",
        "Your library has reached 2,000 snippets.",
      );
    }
    const labels = await resolveLabels(tx, ownerId, names);
    if (!Array.isArray(labels)) return labels;
    const [row] = await tx
      .insert(snippets)
      .values({ ...content, ownerId })
      .returning();
    await addLinks(tx, ownerId, row.id, labels);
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

export async function setSnippetTags(
  ownerId: string,
  opaqueId: string,
  input: string[],
) {
  const id = decodeId("Snippet", opaqueId);
  const parsed = tagNames.safeParse(input);
  if (!parsed.success)
    return problem("INVALID_INPUT", "tags", parsed.error.issues[0].message);

  return withOwnerWrite(ownerId, async (tx) => {
    const owned = and(eq(snippets.ownerId, ownerId), eq(snippets.id, id));
    const [snippet] = await tx.select().from(snippets).where(owned);
    if (!snippet)
      return problem("NOT_FOUND", "snippetId", "Snippet not found.");

    const wanted = await resolveLabels(tx, ownerId, parsed.data);
    if (!Array.isArray(wanted)) return wanted;
    const current = await loadLabels(tx, ownerId, id);
    const oldIds = new Set(current.map((tag) => tag.id));
    const newIds = new Set(wanted.map((tag) => tag.id));
    const added = wanted.filter((tag) => !oldIds.has(tag.id));
    const removed = current
      .filter((tag) => !newIds.has(tag.id))
      .map((tag) => tag.id);
    if (!added.length && !removed.length) return present(snippet, wanted);

    if (removed.length) {
      await tx
        .delete(snippetTags)
        .where(
          and(
            eq(snippetTags.ownerId, ownerId),
            eq(snippetTags.snippetId, id),
            inArray(snippetTags.tagId, removed),
          ),
        );
    }
    await addLinks(tx, ownerId, id, added);
    const [updated] = await tx
      .update(snippets)
      .set({ updatedAt: nextUpdatedAt })
      .where(owned)
      .returning();
    return present(updated, wanted);
  });
}

async function touchTaggedSnippets(
  tx: Transaction,
  ownerId: string,
  tagId: string,
) {
  const linked = tx
    .select({ id: snippetTags.snippetId })
    .from(snippetTags)
    .where(and(eq(snippetTags.ownerId, ownerId), eq(snippetTags.tagId, tagId)));
  await tx
    .update(snippets)
    .set({ updatedAt: nextUpdatedAt })
    .where(and(eq(snippets.ownerId, ownerId), inArray(snippets.id, linked)));
}

export async function renameTag(
  ownerId: string,
  opaqueId: string,
  input: string,
) {
  const id = decodeId("Tag", opaqueId);
  const parsed = tagName.safeParse(input);
  if (!parsed.success)
    return problem("INVALID_INPUT", "name", parsed.error.issues[0].message);

  return withOwnerWrite(ownerId, async (tx) => {
    const owned = and(eq(tags.ownerId, ownerId), eq(tags.id, id));
    const [current] = await tx.select().from(tags).where(owned);
    if (!current) return problem("NOT_FOUND", "id", "Tag not found.");
    if (current.name === parsed.data) return presentTag(current);

    const [collision] = await tx
      .select({ id: tags.id })
      .from(tags)
      .where(and(eq(tags.ownerId, ownerId), eq(tags.name, parsed.data)));
    if (collision)
      return problem(
        "CONFLICT",
        "name",
        "You already have a tag with that name.",
      );

    const [updated] = await tx
      .update(tags)
      .set({
        name: parsed.data,
        updated_at: sql`greatest(date_trunc('milliseconds', clock_timestamp()), ${tags.updated_at} + interval '1 millisecond')`,
      })
      .where(owned)
      .returning();
    await touchTaggedSnippets(tx, ownerId, id);
    return presentTag(updated);
  });
}

export async function deleteTag(ownerId: string, opaqueId: string) {
  const id = decodeId("Tag", opaqueId);
  return withOwnerWrite(ownerId, async (tx) => {
    await touchTaggedSnippets(tx, ownerId, id);
    const deleted = await tx
      .delete(tags)
      .where(and(eq(tags.ownerId, ownerId), eq(tags.id, id)))
      .returning({ id: tags.id });
    return deleted.length === 1;
  });
}
