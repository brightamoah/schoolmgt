import type { Position } from "@athena/contracts";

export interface PositionNode {
  position: Position;
  children: PositionNode[];
}

/** Nests a flat list of positions; the server already sorted siblings. */
export function positionTree(positions: readonly Position[]): PositionNode[] {
  const nodes = new Map(positions.map(position => [
    position.id,
    { position, children: [] } as PositionNode,
  ]));
  const roots: PositionNode[] = [];
  for (const node of nodes.values()) {
    const parent = nodes.get(node.position.parent_id ?? "");
    (parent?.children ?? roots).push(node);
  }
  return roots;
}

/** Matches of a search with everyone above them, so each stays in its place in the tree. */
export function withAncestors(positions: readonly Position[], matches: (position: Position) => boolean): Position[] {
  const byId = new Map(positions.map(position => [position.id, position]));
  const keep = new Set<string>();
  for (const position of positions.filter(matches)) {
    let current: Position | undefined = position;
    while (current && !keep.has(current.id)) {
      keep.add(current.id);
      current = byId.get(current.parent_id ?? "");
    }
  }
  return positions.filter(position => keep.has(position.id));
}
