import { describe, expect, it } from "vitest";
import { formatSchoolScope, parseSchoolScope } from "../src/internal";

describe("the school header", () => {
  it("says the same on both sides", () => {
    for (const schools of [
      null,
      [],
      ["a"],
      ["a", "b"],
    ]) {
      expect(parseSchoolScope(formatSchoolScope(schools))).toEqual(schools);
    }
  });

  it("reads an empty list as no school, never as every school", () => {
    expect(parseSchoolScope("")).toEqual([]);
    expect(parseSchoolScope(" , ")).toEqual([]);
  });
});
