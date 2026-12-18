import type {
  NeighborFragment,
  NeighborhoodFragment,
  SnippetNeighborsQuery,
} from "@/gql/graphql";

export type GraphSnippet = NonNullable<SnippetNeighborsQuery["snippet"]>;
export type Branches = ReadonlyMap<string, NeighborhoodFragment>;
export const maxVisibleNodes = 200;

function byTitle(a: NeighborFragment, b: NeighborFragment) {
  return a.title.localeCompare(b.title, "en") || a.id.localeCompare(b.id, "en");
}

export function graphLayout(root: GraphSnippet, branches: Branches) {
  const visible = new Map<string, NeighborFragment>([[root.id, root]]);
  const arrows = new Map<
    string,
    { id: string; source: string; target: string }
  >();

  function connect(source: string, target: string) {
    const id = source + ":" + target;
    arrows.set(id, { id, source, target });
  }

  for (const id of visible.keys()) {
    const current = id === root.id ? root : branches.get(id);
    if (!current) continue;

    for (const helper of current.dependencies) {
      if (helper.id === root.id) continue;
      visible.set(helper.id, helper);
      connect(id, helper.id);
    }
    for (const caller of current.dependents) {
      if (caller.id === root.id) continue;
      visible.set(caller.id, caller);
      connect(caller.id, id);
    }
    if (visible.size > maxVisibleNodes) return null;
  }

  const incoming = new Map<string, number>();
  const outgoing = new Map<string, string[]>();
  const depth = new Map<string, number>();
  for (const { source, target } of arrows.values()) {
    incoming.set(target, (incoming.get(target) ?? 0) + 1);
    const targets = outgoing.get(source) ?? [];
    targets.push(target);
    outgoing.set(source, targets);
  }

  const queue = [...visible.keys()].filter((id) => !incoming.has(id));
  for (const id of queue) {
    const next = (depth.get(id) ?? 0) + 1;
    for (const target of outgoing.get(id) ?? []) {
      depth.set(target, Math.max(depth.get(target) ?? 0, next));
      const remaining = (incoming.get(target) ?? 0) - 1;
      incoming.set(target, remaining);
      if (remaining === 0) queue.push(target);
    }
  }

  const columns = new Map<number, NeighborFragment[]>();
  const origin = depth.get(root.id) ?? 0;
  for (const item of visible.values()) {
    const column = (depth.get(item.id) ?? 0) - origin;
    const items = columns.get(column) ?? [];
    items.push(item);
    columns.set(column, items);
  }

  const nodes = [...columns].flatMap(([column, items]) =>
    items.sort(byTitle).map((item, index) => ({
      item,
      position: {
        x: column * 250,
        y: (index - (items.length - 1) / 2) * 92,
      },
    })),
  );
  return { nodes, arrows: [...arrows.values()] };
}
