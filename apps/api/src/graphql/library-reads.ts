import { appSchema } from "@deptrix/database";
import { sql, and, asc, eq, getTableColumns, inArray } from "drizzle-orm";
import { encodeId } from "./values.js";
import { presentTag, type TagView, type Transaction } from "./tags.js";
import DataLoader from "dataloader";

const { snippets, snippetTags, tags, snippetDependencies } = appSchema;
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

export function makeSnippetFields(
  tx: Pick<Transaction, "select">,
  ownerId: string,
  cache: boolean,
) {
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
    { cache, maxBatchSize: 100 },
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
    { cache, maxBatchSize: 100 },
  );

  function neighbors(direction: "dependencies" | "dependents") {
    const { snippetId, dependsOnId } = snippetDependencies;
    const [parent, neighbor] =
      direction === "dependencies"
        ? [snippetId, dependsOnId]
        : [dependsOnId, snippetId];

    return new DataLoader<string, SnippetView[]>(
      async (ids) => {
        const rows = await tx
          .select({ parentId: parent, row: snippetColumns })
          .from(snippetDependencies)
          .innerJoin(
            snippets,
            and(
              eq(snippets.id, neighbor),
              eq(snippets.ownerId, snippetDependencies.ownerId),
            ),
          )
          .where(
            and(
              eq(snippetDependencies.ownerId, ownerId),
              inArray(parent, [...ids]),
            ),
          )
          .orderBy(
            asc(sql`lower(${snippets.title}) collate "C"`),
            asc(snippets.id),
          );

        const grouped = new Map<string, SnippetView[]>();
        for (const { parentId, row } of rows) {
          const list = grouped.get(parentId) ?? [];
          list.push(snippetSummary(row));
          grouped.set(parentId, list);
        }
        return ids.map((id) => grouped.get(id) ?? []);
      },
      { cache, maxBatchSize: 100 },
    );
  }

  return {
    tagsBySnippet,
    codeBySnippet,
    dependencies: neighbors("dependencies"),
    dependents: neighbors("dependents"),
  };
}

export function makeLibraryReads(tx: Transaction, ownerId: string) {
  return { tx, ownerId, ...makeSnippetFields(tx, ownerId, true) };
}

export type LibraryReads = ReturnType<typeof makeLibraryReads>;
