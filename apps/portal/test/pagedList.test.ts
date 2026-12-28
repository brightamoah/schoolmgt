import { describe, expect, it } from "vitest";
import { changesData, createFreshness, FRESH_FOR_MS } from "../app/utils/freshness";
import { appendRows, hasAllRows, matchesSearch, missingChunks, rowsWanted } from "../app/utils/pagedList";

describe("lists loaded 200 rows at a time", () => {
  it("asks for the next rows on page 8, before page 10 ends them", () => {
    expect(missingChunks(200, rowsWanted(1), 950)).toEqual([]);
    expect(missingChunks(200, rowsWanted(7), 950)).toEqual([]);
    expect(missingChunks(200, rowsWanted(8), 950)).toEqual([2]);
    expect(missingChunks(400, rowsWanted(18), 950)).toEqual([3]);
  });

  it("loads everything in between after a jump to a far page", () => {
    expect(missingChunks(200, rowsWanted(48), 950)).toEqual([2, 3, 4, 5]);
  });

  it("knows when every row is there, also after one was removed on screen", () => {
    expect(hasAllRows(120, 120)).toBe(true);
    expect(hasAllRows(399, 400)).toBe(true);
    expect(hasAllRows(200, 201)).toBe(false);
    expect(missingChunks(200, 2_000, 200)).toEqual([]);
  });

  it("never shows a row twice", () => {
    expect(appendRows(["a", "b"], ["b", "c"], row => row)).toEqual(["a", "b", "c"]);
  });

  it("finds words in any order, whatever the case or accents", () => {
    expect(matchesSearch(["Adjoa", null, "Mensah", "AK/2026/001"], "mensah adj")).toBe(true);
    expect(matchesSearch(["Zoé", "Owusu"], "zoe")).toBe(true);
    expect(matchesSearch(["Adjoa", "Mensah"], "kofi")).toBe(false);
  });
});

describe("data that may be out of date", () => {
  it("is loaded again after something was saved", () => {
    const fresh = createFreshness(() => 1_000);
    fresh.loaded("list");
    expect(fresh.stale("list")).toBe(false);

    fresh.changed();
    expect(fresh.outdatedKeys()).toEqual(["list"]);
    expect(fresh.stale("list")).toBe(true);
  });

  it("is fresh again once it was loaded after the change", () => {
    let now = 1_000;
    const fresh = createFreshness(() => now);
    fresh.loaded("list");
    fresh.changed();
    now += 5;
    fresh.loaded("list");
    expect(fresh.stale("list")).toBe(false);

    now += FRESH_FOR_MS + 1;
    expect(fresh.stale("list")).toBe(true);
    expect(fresh.outdatedKeys()).toEqual([]);
  });

  it("only counts requests that change something", () => {
    expect(changesData("POST", "/api/learners")).toBe(true);
    expect(changesData("put", "/api/people/members/1")).toBe(true);
    expect(changesData("GET", "/api/learners")).toBe(false);
    expect(changesData("PUT", "/api/drafts/subjects")).toBe(false);
  });
});
