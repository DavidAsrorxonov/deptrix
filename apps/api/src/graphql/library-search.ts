import { appSchema } from "@deptrix/database";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "../database.js";
import type {
  QuerySnippetsArgs,
  QueryTagsArgs,
} from "./generated/resolvers.js";
import {
  badInput,
  connection,
  cursorFor,
  firstPageSize,
} from "./library-page.js";
import { tagName, text } from "./snippet-input.js";
import { loadLabels, present as presentSnippet } from "./snippets.js";
import { presentTag } from "./tags.js";

const { snippets, tags, snippetTags } = appSchema;
const snapshot = {
  isolationLevel: "repeatable read",
  accessMode: "read only",
} as const;

function searchTerm(raw?: string | null) {
  const result = text.safeParse((raw ?? "").trim());
  if (!result.success || [...result.data].length > 200) {
    badInput("Use valid search text of at most 200 characters.");
  }
  return result.data;
}

function literalPattern(term: string) {
  return "%" + term.replace(/[\\%_]/g, "\\$&") + "%";
}

function exactTag(raw?: string | null) {
  if (raw == null) return null;
  const parsed = tagName.safeParse(raw);
  if (!parsed.success) badInput("Use a tag name of 1–40 characters.");
  return parsed.data;
}

export function searchSnippets(ownerId: string, args: QuerySnippetsArgs) {
  const first = firstPageSize(args.first, args.after);
  const search = searchTerm(args.filter?.search);
  const tag = exactTag(args.filter?.tagName);
  const language = args.filter?.language ?? null;
  const visibility = args.filter?.visibility ?? null;
  const field = args.sort?.field ?? "UPDATED_AT";
  const direction = args.sort?.direction ?? "DESC";
  const order = direction === "ASC" ? asc : desc;
  const titleKey = sql<string>`lower(${snippets.title}) collate "C"`;
  const sortKeys = {
    TITLE: titleKey,
    CREATED_AT: snippets.createdAt,
    UPDATED_AT: snippets.updatedAt,
  };
  const cursor = cursorFor(
    "snippets",
    ownerId,
    [search, tag, language, visibility],
    field,
    direction,
  );

  return db.transaction(async (tx) => {
    const pattern = literalPattern(search);
    const matchingIds =
      tag === null
        ? undefined
        : tx
            .select({ id: snippetTags.snippetId })
            .from(snippetTags)
            .innerJoin(
              tags,
              and(
                eq(tags.id, snippetTags.tagId),
                eq(tags.ownerId, snippetTags.ownerId),
              ),
            )
            .where(and(eq(snippetTags.ownerId, ownerId), eq(tags.name, tag)));

    const where = and(
      eq(snippets.ownerId, ownerId),
      search
        ? or(
            ilike(snippets.title, pattern),
            ilike(snippets.description, pattern),
            ilike(snippets.code, pattern),
          )
        : undefined,
      language ? eq(snippets.language, language) : undefined,
      visibility ? eq(snippets.visibility, visibility) : undefined,
      matchingIds ? inArray(snippets.id, matchingIds) : undefined,
    );
    const rows = await tx
      .select({ row: snippets, titleKey })
      .from(snippets)
      .where(where)
      .orderBy(order(sortKeys[field]), order(snippets.id))
      .limit(first + 1);
    const totalCount = await tx.$count(snippets, where);
    const edges = [];
    for (const { row, titleKey: title } of rows.slice(0, first)) {
      const values = {
        TITLE: title,
        CREATED_AT: row.createdAt.toISOString(),
        UPDATED_AT: row.updatedAt.toISOString(),
      };
      const labels = await loadLabels(tx, ownerId, row.id);
      edges.push({
        cursor: cursor(values[field], row.id),
        node: presentSnippet(row, labels),
      });
    }
    return connection(edges, totalCount, rows.length > first);
  }, snapshot);
}

export function searchTags(ownerId: string, args: QueryTagsArgs) {
  const first = firstPageSize(args.first, args.after);
  const search = searchTerm(args.search)
    .normalize("NFC")
    .toLowerCase()
    .normalize("NFC");
  const where = and(
    eq(tags.ownerId, ownerId),
    search ? ilike(tags.name, literalPattern(search)) : undefined,
  );
  const cursor = cursorFor("tags", ownerId, [search], "NAME", "ASC");

  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(tags)
      .where(where)
      .orderBy(asc(sql`${tags.name} collate "C"`), asc(tags.id))
      .limit(first + 1);
    const totalCount = await tx.$count(tags, where);
    const edges = rows.slice(0, first).map((tag) => ({
      cursor: cursor(tag.name, tag.id),
      node: presentTag(tag),
    }));
    return connection(edges, totalCount, rows.length > first);
  }, snapshot);
}
