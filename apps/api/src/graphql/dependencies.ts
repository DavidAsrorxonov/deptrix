import { appSchema } from "@deptrix/database";
import { and, inArray, sql, eq } from "drizzle-orm";
import { GraphQLError } from "graphql";
import { snippetColumns, snippetSummary } from "./library-reads.js";
import type { Transaction } from "./tags.js";
import { problem } from "./snippet-input.js";
import { decodeId } from "./values.js";
import { nextUpdatedAt, withOwnerWrite } from "./snippets.js";

const { snippets, snippetDependencies: edges } = appSchema;
const maxNeighbors = 50;

async function checkNewLink(
  tx: Transaction,
  ownerId: string,
  sourceId: string,
  targetId: string,
) {
  const owned = eq(edges.ownerId, ownerId);
  const outgoing = await tx.$count(
    edges,
    and(owned, eq(edges.snippetId, sourceId)),
  );

  if (outgoing >= maxNeighbors) {
    return problem(
      "LIMIT_EXCEEDED",
      "dependencies",
      "A snippet can have at most 50 dependencies.",
    );
  }

  const incoming = await tx.$count(
    edges,
    and(owned, eq(edges.dependsOnId, targetId)),
  );
  if (incoming >= maxNeighbors) {
    return problem(
      "LIMIT_EXCEEDED",
      "dependents",
      "A snippet can have at most 50 dependents.",
    );
  }

  const result = await tx.execute<{ would_cycle: boolean }>(sql`
    WITH RECURSIVE reachable(id) AS (
      SELECT ${targetId}::uuid
      UNION
      SELECT e.depends_on_id
      FROM snippet_dependencies AS e
      JOIN reachable AS r ON e.snippet_id = r.id
      WHERE e.owner_id = ${ownerId}
    )
    SELECT EXISTS (SELECT 1 FROM reachable WHERE id = ${sourceId}::uuid) AS would_cycle
  `);

  if (result.rows[0].would_cycle) {
    return problem(
      "CIRCULAR_DEPENDENCY",
      "dependsOnId",
      "This link would create a dependency cycle.",
    );
  }
}

function canRetry(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if ("code" in error && (error.code === "40001" || error.code === "40P01"))
    return true;
  return canRetry(error.cause);
}

export async function changeDependency(
  ownerId: string,
  snippetId: string,
  dependsOnId: string,
  action: "link" | "unlink",
) {
  const sourceId = decodeId("Snippet", snippetId).toLowerCase();
  const targetId = decodeId("Snippet", dependsOnId).toLowerCase();

  async function write(tx: Transaction) {
    const endpoints = await tx
      .select(snippetColumns)
      .from(snippets)
      .where(
        and(
          eq(snippets.ownerId, ownerId),
          inArray(snippets.id, [sourceId, targetId]),
        ),
      );

    const source = endpoints.find((row) => row.id === sourceId);
    if (!source) return problem("NOT_FOUND", "snippetId", "Snippet not found.");
    if (!endpoints.some((row) => row.id === targetId)) {
      return problem("NOT_FOUND", "dependsOnId", "Snippet not found");
    }

    const edge = and(
      eq(edges.ownerId, ownerId),
      eq(edges.snippetId, sourceId),
      eq(edges.dependsOnId, targetId),
    );
    if (action === "link") {
      if (sourceId === targetId) {
        return problem(
          "SELF_DEPENDENCY",
          "dependsOnId",
          "A snippet cannot depend on itself.",
        );
      }

      const [existing] = await tx
        .select({ id: edges.snippetId })
        .from(edges)
        .where(edge);
      if (existing) return snippetSummary(source);

      const error = await checkNewLink(tx, ownerId, sourceId, targetId);
      if (error) return error;
      await tx
        .insert(edges)
        .values({ ownerId, snippetId: sourceId, dependsOnId: targetId });
    } else {
      const removed = await tx
        .delete(edges)
        .where(edge)
        .returning({ id: edges.snippetId });
      if (!removed.length) return snippetSummary(source);
    }

    const [updated] = await tx
      .update(snippets)
      .set({ updatedAt: nextUpdatedAt })
      .where(and(eq(snippets.ownerId, ownerId), eq(snippets.id, sourceId)))
      .returning(snippetColumns);
    return snippetSummary(updated);
  }

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await withOwnerWrite(ownerId, write);
    } catch (error) {
      if (!canRetry(error)) throw error;
    }
  }
  throw new GraphQLError("The graph is busy. Try again.", {
    extensions: { code: "RETRYABLE" },
  });
}
