import type { BatchField, BatchRow } from "../app/utils/batchRows";
import { describe, expect, it } from "vitest";
import { batchProblems, isBlankRow, pastedCells, suggestCode } from "../app/utils/batchRows";

const fields: BatchField[] = [
  {
    key: "level",
    label: "Level",
    type: "select",
    initial: "none",
  },
  { key: "code", label: "Code", required: true },
  { key: "name", label: "Name", required: true },
];
function row(key: number, code: string, name: string): BatchRow {
  return {
    key,
    values: { level: "none", code, name },
  };
}

describe("adding several entries", () => {
  it("ignores rows nobody filled in", () => {
    expect(isBlankRow(row(1, "", " "), fields)).toBe(true);
    expect(isBlankRow(row(1, "", "Maths"), fields)).toBe(false);
  });

  it("finds missing, repeated and used codes whatever the case", () => {
    expect(batchProblems([
      row(1, "eng", "English"),
      row(2, "MATH", "Maths"),
      row(3, "math", "Maths 2"),
      row(4, "", "Art"),
    ], fields, ["ENG"]))
      .toEqual({
        1: { code: "taken" },
        3: { code: "repeated" },
        4: { code: "required" },
      });
  });

  it("marks codes the server would refuse", () => {
    expect(batchProblems([
      row(1, "KG1 A", "KG 1 A"),
      row(2, "KG1-A", "KG 1 A"),
      row(3, "-A", "A"),
    ], fields, []))
      .toEqual({
        1: { code: "invalid" },
        3: { code: "invalid" },
      });
  });

  it.each([
    ["KG1 A", "KG1-A"],
    [" jhs 2 / b ", "JHS-2-B"],
    ["-A", "A"],
    ["??", "KG1-A"],
  ])("suggests a code for %s", (typed, code) => {
    expect(suggestCode(typed)).toBe(code);
  });

  it("splits a pasted list or spreadsheet range, and leaves ordinary text alone", () => {
    expect(pastedCells("MATH\tMathematics\r\nENG\tEnglish\r\n")).toEqual([
      ["MATH", "Mathematics"],
      ["ENG", "English"],
    ]);
    expect(pastedCells("Maths\nEnglish")).toEqual([
      ["Maths"],
      ["English"],
    ]);
    expect(pastedCells("Core Mathematics")).toBeNull();
  });
});
