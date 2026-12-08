import { GraphQLError } from "graphql";
import { createHmac } from "node:crypto";
import { env } from "../env.js";

export function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: "BAD_USER_INPUT" } });
}

export function firstPageSize(first = 20, after?: string | null) {
  if (after != null) badInput("Only the frist page is available in this step.");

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

export function cursorFor(
  resource: "snippets" | "tags",
  ownerid: string,
  filters: readonly (string | null)[],
  sort: string,
  direction: "ASC" | "DESC",
) {
  const scope = sign("owner", ownerid);
  const filter = sign("filter", JSON.stringify(filters));
  return (value: string, id: string) => {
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
  };
}

export function connection<T>(
  edges: { cursor: string; node: T }[],
  totalCount: number,
  hasNextPage: boolean,
) {
  return {
    edges,
    totalCount,
    pageInfo: {
      startCursor: edges[0]?.cursor ?? null,
      endCursor: edges.at(-1)?.cursor ?? null,
      hasNextPage,
      hasPreviousPage: false,
    },
  };
}
