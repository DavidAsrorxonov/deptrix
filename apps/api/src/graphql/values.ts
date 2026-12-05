import { GraphQLError, GraphQLScalarType, Kind } from "graphql";
import { z } from "zod";

type NodeKind = "Snippet" | "Tag";

export function encodeId(kind: NodeKind, uuid: string) {
  return Buffer.from(`${kind}:${uuid}`).toString("base64url");
}

export function decodeNodeId(
  id: string,
  expectedKind?: NodeKind,
): { kind: NodeKind; uuid: string } {
  if (id.length <= 64) {
    const [kind, uuid] = Buffer.from(id, "base64url")
      .toString("utf8")
      .split(":");

    if (
      (kind === "Snippet" || kind === "Tag") &&
      (expectedKind === undefined || kind === expectedKind) &&
      z.uuid().safeParse(uuid).success &&
      encodeId(kind, uuid) === id
    ) {
      return { kind, uuid };
    }
  }
  throw new GraphQLError(`Expected a valid ${expectedKind ?? "node"} ID.`, {
    extensions: { code: "BAD_USER_INPUT" },
  });
}

export function decodeId(kind: NodeKind, id: string) {
  return decodeNodeId(id, kind).uuid;
}

const timestamp = z.iso.datetime({ offset: true });

function parseDateTime(value: unknown) {
  const result = timestamp.safeParse(value);
  if (result.success) {
    const date = new Date(result.data);
    if (Number.isFinite(date.getTime())) return date;
  }
  throw new GraphQLError("Expected as ISO timestamp with a time zone.");
}

export const dateTime = new GraphQLScalarType({
  name: "DateTime",
  serialize(value) {
    if (!(value instanceof Date) || !Number.isFinite(value.getTime())) {
      throw new Error("Invalid stored timestamp");
    }
    return value.toISOString();
  },
  parseValue: parseDateTime,
  parseLiteral(node) {
    return parseDateTime(node.kind === Kind.STRING ? node.value : undefined);
  },
});
