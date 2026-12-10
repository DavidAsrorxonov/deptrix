import { appSchema } from "@deptrix/database";
import { and, asc, eq, getTableColumns, inArray } from "drizzle-orm";
import { encodeId } from "./values.js";
import { presentTag, type TagView, type Transaction } from "./tags.js";
import DataLoader from "dataloader";

const { snippets, snippetTags, tags } = appSchema;
const { code, ...metadata } = getTableColumns(snippets);
export const snippetColumns = metadata;
type SnippetMetadata = Omit<typeof snippets.$inferSelect, "code">;

export function snippetSummary(row: SnippetMetadata) {
  return {
    ...row,
    __typename: "Snippet" as const,
    rowId: row.id,
    id: encodeId("Snippet", row.id),
  };
}

export type SnippetView = ReturnType<typeof snippetSummary> & {
  code?: string;
  tags?: TagView[];
};

export function makeLibraryReads(tx: Transaction, ownerId: string) {
  const tagsBySnippet = new DataLoader<string, TagView[]>(
    async (ids) => {
      const links = await tx
        .select({ snippetId: snippetTags.snippetId, tag: tags })
        .from(snippetTags)
        .innerJoin(
          tags,
          and(
            eq(tags.id, snippetTags.tagId),
            eq(tags.ownerId, snippetTags.ownerId),
          ),
        )
        .where(
          and(
            eq(snippetTags.ownerId, ownerId),
            inArray(snippetTags.snippetId, [...ids]),
          ),
        )
        .orderBy(asc(tags.name), asc(tags.id));

      const grouped = new Map<string, TagView[]>();
      for (const { snippetId, tag } of links) {
        const list = grouped.get(snippetId) ?? [];
        list.push(presentTag(tag));
        grouped.set(snippetId, list);
      }

      return ids.map((id) => grouped.get(id) ?? []);
    },
    { maxBatchSize: 100 },
  );

  const codeBySnippet = new DataLoader<string, string>(
    async (ids) => {
      const rows = await tx
        .select({ id: snippets.id, code })
        .from(snippets)
        .where(
          and(eq(snippets.ownerId, ownerId), inArray(snippets.id, [...ids])),
        );
      const values = new Map(rows.map((row) => [row.id, row.code]));
      return ids.map(
        (id) => values.get(id) ?? new Error("Snippet unavailable."),
      );
    },
    { maxBatchSize: 100 },
  );

  return { tx, ownerId, tagsBySnippet, codeBySnippet };
}

export type LibraryReads = ReturnType<typeof makeLibraryReads>;
