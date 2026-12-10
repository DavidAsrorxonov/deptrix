import { appSchema } from "@deptrix/database";
import { db } from "../database.js";
import { encodeId } from "./values.js";
import { problem } from "./snippet-input.js";
import { and, asc, count, eq, inArray } from "drizzle-orm";
import DataLoader from "dataloader";

const { tags, snippetTags } = appSchema;
export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type TagRow = typeof tags.$inferSelect;

export function presentTag(tag: TagRow) {
  return {
    __typename: "Tag" as const,
    id: encodeId("Tag", tag.id),
    rowId: tag.id,
    name: tag.name,
    createdAt: tag.createdAt,
    updatedAt: tag.updated_at,
  };
}

export type TagView = ReturnType<typeof presentTag>;

export async function readTagById(
  tx: Transaction,
  ownerId: string,
  id: string,
) {
  const [tag] = await tx
    .select()
    .from(tags)
    .where(and(eq(tags.ownerId, ownerId), eq(tags.id, id)));

  return tag ? presentTag(tag) : null;
}

export async function resolveLabels(
  tx: Transaction,
  ownerId: string,
  names: string[],
) {
  if (names.length > 20) {
    return problem("LIMIT_EXCEEDED", "tags", "Use at most 20 distinct tags.");
  }
  if (!names.length) return [];

  const matches = and(eq(tags.ownerId, ownerId), inArray(tags.name, names));
  const load = () =>
    tx.select().from(tags).where(matches).orderBy(asc(tags.name), asc(tags.id));
  const existing = await load();
  const found = new Set(existing.map((tag) => tag.name));
  const missing = names.filter((name) => !found.has(name));
  if (!missing.length) return existing;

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

  return load();
}

export async function addLinks(
  tx: Transaction,
  ownerId: string,
  snippetId: string,
  labels: TagRow[],
) {
  if (labels.length) {
    await tx
      .insert(snippetTags)
      .values(labels.map((tag) => ({ ownerId, snippetId, tagId: tag.id })));
  }
}

export function makeTagCounts(
  getOwnerId: () => string,
  reader: Pick<Transaction, "select"> = db,
) {
  return new DataLoader<string, number>(
    async (ids) => {
      const rows = await reader
        .select({ id: snippetTags.tagId, total: count() })
        .from(snippetTags)
        .where(
          and(
            eq(snippetTags.ownerId, getOwnerId()),
            inArray(snippetTags.tagId, [...ids]),
          ),
        )
        .groupBy(snippetTags.tagId);
      const totals = new Map(rows.map((row) => [row.id, row.total]));
      return ids.map((id) => totals.get(id) ?? 0);
    },
    { cache: false, maxBatchSize: 100 },
  );
}
