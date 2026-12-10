import { GraphQLError } from "graphql";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../env.js";
import { SortDirection, SortField } from "./generated/resolvers.js";
import z from "zod";
import { text } from "./snippet-input.js";
import { gt, gte, lt, lte, sql, SQLWrapper } from "drizzle-orm";
import { SnippetView } from "./library-reads.js";
import { TagView } from "./tags.js";

export function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: "BAD_USER_INPUT" } });
}

export function pageSize(first = 20) {
  if (!Number.isInteger(first) || first < 1 || first > 50) {
    badInput("Use a page size from 1 to 50.");
  }

  return first;
}

function sign(domain: string, value: string) {
  return createHmac("sha256", Buffer.from(env.CURSOR_SECRET, "hex"))
    .update(domain)
    .update("\0")
    .update(value)
    .digest("base64url");
}

type Position = { value: string; id: string };

export function cursorFor(
  resource: "snippets" | "tags",
  ownerid: string,
  filters: readonly (string | null)[],
  sort: SortField | "NAME",
  direction: SortDirection,
) {
  const scope = sign("owner", ownerid);
  const filter = sign("filter", JSON.stringify(filters));
  const isTime = sort === "CREATED_AT" || sort === "UPDATED_AT";
  const schema = z.strictObject({
    v: z.literal(1),
    resource: z.literal(resource),
    scope: z.literal(scope),
    filter: z.literal(filter),
    sort: z.literal(sort),
    direction: z.literal(direction),
    value: isTime ? z.iso.datetime({ precision: 3 }) : text.min(1),
    id: z.uuid(),
  });

  function encode(value: string, id: string) {
    const payload = JSON.stringify({
      v: 1,
      resource,
      scope,
      filter,
      sort,
      direction,
      value,
      id,
    });
    const body = Buffer.from(payload).toString("base64url");
    return body + "." + sign("cursor", body);
  }

  function decode(token?: string | null): Position | null {
    if (token == null) return null;

    const invalid = () => badInput("Invalid cursor for this library query.");
    if (token.length > 4096) return invalid();
    const match = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})$/.exec(token);
    if (!match || match[0] !== token) return invalid();
    const [, body, signature] = match;
    if (
      !timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(sign("cursor", body)),
      )
    ) {
      return invalid();
    }
    let payload: unknown;
    try {
      payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    } catch {
      return invalid();
    }
    const parsed = schema.safeParse(payload);
    if (!parsed.success) return invalid();
    const { value, id } = parsed.data;
    return { value, id };
  }

  return { encode, decode };
}

export function seek(
  key: SQLWrapper,
  id: SQLWrapper,
  position: Position,
  direction: SortDirection,
) {
  const row = sql`(${key}, ${id})`;
  const boundary = sql`(${position.value}, ${position.id}::uuid)`;
  return direction === "ASC"
    ? { later: gt(row, boundary), earlierOrEqual: lte(row, boundary) }
    : { later: lt(row, boundary), earlierOrEqual: gte(row, boundary) };
}

export function connection<T>(
  edges: { cursor: string; node: T }[],
  countMatches: () => PromiseLike<number>,
  hasNextPage: boolean,
  hasPreviousPage: boolean,
) {
  let pending: Promise<number> | undefined;
  return {
    edges,
    totalCount: () => (pending ??= Promise.resolve(countMatches())),
    pageInfo: {
      startCursor: edges[0]?.cursor ?? null,
      endCursor: edges.at(-1)?.cursor ?? null,
      hasNextPage,
      hasPreviousPage,
    },
  };
}

export type SnippetPage = ReturnType<typeof connection<SnippetView>>;
export type TagPage = ReturnType<typeof connection<TagView>>;
