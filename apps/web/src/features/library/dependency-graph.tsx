"use client";

import "@xyflow/react/dist/style.css";
import { useApolloClient, useFragment } from "@apollo/client/react";
import {
  Background,
  Controls,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  SnippetNeighborsDocument,
  NeighborhoodFragmentDoc,
  type NeighborhoodFragment,
} from "@/gql/graphql";
import {
  graphLayout,
  maxVisibleNodes,
  type GraphSnippet,
} from "./graph-layout";
import { useSessionRedirect } from "./library-feedback";
import { languages } from "./snippet-languages";

type GraphProps = {
  root: GraphSnippet;
  busy: boolean;
  changing: boolean;
  onExpanding: (value: boolean) => void;
};

export default function DependencyGraph({
  root,
  busy,
  changing,
  onExpanding,
}: GraphProps) {
  const client = useApolloClient();
  const { resolvedTheme } = useTheme();
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState(root.id);
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState("");
  const lock = useRef(false);
  const redirecting = useSessionRedirect(error);

  const live = useFragment({
    fragment: NeighborhoodFragmentDoc,
    fragmentName: "Neighborhood",
    from: expandedIds.map((id) => ({ __typename: "Snippet" as const, id })),
  });
  const branches = new Map<string, NeighborhoodFragment>();
  if (live.complete) {
    for (const branch of live.data) branches.set(branch.id, branch);
  }
  const graph = graphLayout(root, branches);

  function select(id: string) {
    setSelectedId(id);
    setMessage("");
  }

  async function expand(id: string) {
    if (lock.current || changing) return;
    lock.current = true;
    onExpanding(true);
    setError(null);
    setMessage("");
    try {
      const { data } = await client.query({
        query: SnippetNeighborsDocument,
        variables: { id },
        fetchPolicy: "network-only",
      });
      const snippet = data?.snippet;
      if (!snippet) {
        setMessage("This snippet is no longer available. Refresh the page.");
        return;
      }
      const next = new Map(branches);
      next.set(id, snippet);
      if (!graphLayout(root, next)) {
        setMessage(
          `This would exceed ${maxVisibleNodes} nodes. Collapse a branch or open the selected snippet to start there.`,
        );
        return;
      }
      setExpandedIds([...next.keys()]);
    } catch (reason) {
      setError(reason);
      setMessage("Could not load these neighbors. Choose Expand to retry.");
    } finally {
      lock.current = false;
      onExpanding(false);
    }
  }

  function collapse(id: string) {
    setExpandedIds((ids) => ids.filter((key) => key !== id));
    setMessage("");
  }

  if (redirecting) return <p role="status">Checking your session...</p>;
  if (!graph || !live.complete) {
    return (
      <div className="grid justify-items-start gap-2">
        <p role="alert">
          {!graph
            ? `The graph exceeds ${maxVisibleNodes} nodes.`
            : "An expanded snippet is no longer in the cache."}
        </p>
        <Button
          type="button"
          disabled={busy || changing}
          onClick={() => {
            setExpandedIds([]);
            select(root.id);
          }}
        >
          Collapse all
        </Button>
      </div>
    );
  }

  const visible = new Set(graph.nodes.map(({ item }) => item.id));
  const reachable = expandedIds.filter((id) => visible.has(id));
  if (reachable.length !== expandedIds.length) setExpandedIds(reachable);
  if (!visible.has(selectedId)) setSelectedId(root.id);

  const selected =
    graph.nodes.find(({ item }) => item.id === selectedId)?.item ?? root;
  const expanded = branches.has(selected.id);
  const nodes: Node[] = graph.nodes.map(({ item, position }) => ({
    id: item.id,
    position,
    className: "nopan",
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    style: {
      width: 184,
      padding: 0,
      borderRadius: 6,
      border:
        item.id === selected.id
          ? "2px solid var(--primary)"
          : "1px solid var(--border)",
      background: "var(--background)",
      color: "var(--foreground)",
    },
    data: {
      label: (
        <button
          type="button"
          className="nodrag nopan pointer-events-auto grid w-full gap-1 rounded-md px-3 py-2 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary"
          aria-pressed={item.id === selected.id}
          title={item.title}
          onClick={() => select(item.id)}
        >
          <span className="truncate font-medium">{item.title}</span>
          <span className="truncate text-xs text-muted-foreground">
            {languages[item.language]}
            {item.id === root.id
              ? " · Start"
              : branches.has(item.id)
                ? " · Expanded"
                : ""}
          </span>
        </button>
      ),
    },
  }));
  const edges: Edge[] = graph.arrows.map((arrow) => {
    const active = arrow.source === selected.id || arrow.target === selected.id;
    const color = active ? "var(--primary)" : "var(--muted-foreground)";
    return {
      ...arrow,
      style: { stroke: color, strokeWidth: active ? 2 : 1.5 },
      markerEnd: { type: MarkerType.ArrowClosed, color },
    };
  });

  return (
    <section aria-label="Dependency graph" className="grid min-w-0 gap-3">
      <p className="text-xs text-muted-foreground">
        A → B means A depends on B · {nodes.length} of {maxVisibleNodes} nodes
      </p>
      <div className="h-[min(60svh,30rem)] min-h-72 w-full min-w-0 overflow-hidden rounded-md border border-border">
        <ReactFlow
          key={nodes
            .map((node) => node.id)
            .sort()
            .join(":")}
          nodes={nodes}
          edges={edges}
          colorMode={resolvedTheme === "dark" ? "dark" : "light"}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={false}
          deleteKeyCode={null}
          minZoom={0.05}
          fitView
          fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
        >
          <Background gap={20} size={1} color="var(--border)" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      {nodes.length === 1 && (
        <p role="status">This snippet has no links yet.</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 wrap-anywhere font-medium">
          {selected.title}
        </p>
        {selected.id !== root.id && (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || changing}
              onClick={() =>
                expanded ? collapse(selected.id) : void expand(selected.id)
              }
            >
              {expanded ? "Collapse" : "Expand"}
            </Button>
            <Link
              href={`/library/${encodeURIComponent(selected.id)}`}
              className="text-primary underline underline-offset-4"
            >
              Open snippet
            </Link>
          </>
        )}
      </div>
      {busy && <p role="status">Loading neighbors...</p>}
      {message && <p role="alert">{message}</p>}
    </section>
  );
}
