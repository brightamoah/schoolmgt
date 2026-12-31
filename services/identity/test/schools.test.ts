import { describe, expect, it } from "vitest";
import { chooseSchools, coversSchools, joinedNames, schoolScopeOf } from "../src/utils/schools";

const [A, B, C] = ["a", "b", "c"] as const;
const all = [A, B, C];

describe("which schools somebody may work with", () => {
  it("gives every school to a tenant administrator only", () => {
    expect(schoolScopeOf({
      role: "tenant_admin",
      institutionIds: [A],
    })).toBeNull();
    expect(schoolScopeOf({
      role: "institution_admin",
      institutionIds: [A],
    })).toEqual([A]);
    expect(schoolScopeOf({ role: "teacher", institutionIds: [] })).toEqual([]);
  });

  it("covers a person only with all of their schools", () => {
    expect(coversSchools(null, [A, B])).toBe(true);
    expect(coversSchools([A], [A])).toBe(true);
    expect(coversSchools([A], [A, B])).toBe(false);
    expect(coversSchools([], [A])).toBe(false);
  });
});

describe("choosing the schools of a person", () => {
  it("refuses a school the actor does not have, or that does not exist", () => {
    expect(chooseSchools({
      scope: [A],
      all,
      requested: [B],
    })).toEqual({ ok: false, code: "SCHOOL_NOT_ALLOWED" });
    expect(chooseSchools({
      scope: null,
      all,
      requested: ["x"],
    })).toEqual({ ok: false, code: "SCHOOL_NOT_ALLOWED" });
  });

  it("keeps the schools the actor cannot see", () => {
    expect(chooseSchools({
      scope: [A],
      all,
      requested: [A],
      current: [B],
    })).toEqual({
      ok: true,
      institutionIds: [B, A],
    });
    expect(chooseSchools({
      scope: [A],
      all,
      requested: [],
      current: [A, B],
    })).toEqual({
      ok: true,
      institutionIds: [B],
    });
    expect(chooseSchools({
      scope: [A],
      all,
      requested: [A, B],
      current: [A, B],
    })).toEqual({
      ok: true,
      institutionIds: [B, A],
    });
  });

  it("asks for a school, except where there is only one or none", () => {
    expect(chooseSchools({ scope: null, all, requested: [] })).toEqual({ ok: false, code: "SCHOOL_REQUIRED" });
    expect(chooseSchools({
      scope: null,
      all: [A],
      requested: [],
    })).toEqual({
      ok: true,
      institutionIds: [A],
    });
    expect(chooseSchools({
      scope: [],
      all: [A],
      requested: [],
    })).toEqual({ ok: false, code: "SCHOOL_REQUIRED" });
    expect(chooseSchools({ scope: null, all: [], requested: [] })).toEqual({ ok: true, institutionIds: [] });
  });
});

describe("what an invitation says somebody joins", () => {
  const schools = [
    "Adom Primary",
    "Adom Senior High",
    "Adom Nursery",
    "Adom Technical",
    "Adom College",
  ]
    .map((name, index) => ({ id: `s${index}`, name }));
  const names = (ids: string[], from = schools) => joinedNames(ids, { schools: from, tenantName: "Adom Schools" });

  it("names the chosen schools", () => {
    expect(names(["s1"])).toEqual(["Adom Senior High"]);
    expect(names(["s0", "s2"])).toEqual(["Adom Primary", "Adom Nursery"]);
    // The only school is still the one that was chosen.
    expect(names(["s0"], schools.slice(0, 1))).toEqual(["Adom Primary"]);
  });

  it("names the organisation for all of its schools, for none, and for too many to list", () => {
    expect(names(["s0", "s1"], schools.slice(0, 2))).toEqual(["Adom Schools"]);
    expect(names([])).toEqual(["Adom Schools"]);
    expect(names(["s0", "s1", "s2", "s3"])).toEqual(["Adom Schools"]);
  });
});
