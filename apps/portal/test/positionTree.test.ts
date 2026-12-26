import type { Position } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { positionTree, withAncestors } from "../app/utils/positionTree";

function position(id: string, parent: string | null): Position {
  return {
    id,
    parent_id: parent,
    title: id,
    department: null,
    institution_id: null,
    sequence: 1,
    holders: [],
  };
}
const chart = [
  position("head", null),
  position("deputy", "head"),
  position("teacher", "deputy"),
  position("bursar", "head"),
];

describe("organogram tree", () => {
  it("nests positions in the order they arrive", () => {
    const [head] = positionTree(chart);
    expect(head!.children.map(node => node.position.id)).toEqual(["deputy", "bursar"]);
    expect(head!.children[0]!.children[0]!.position.id).toBe("teacher");
  });

  it("keeps the path to a match", () => {
    expect(withAncestors(chart, item => item.id === "teacher").map(item => item.id)).toEqual(["head", "deputy", "teacher"]);
  });
});
