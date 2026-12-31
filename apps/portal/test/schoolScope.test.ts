import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  hasEverySchool,
  listAllowedInstitutions,
  mayUseSchool,
  requestSchools,
  requireEverySchool,
  setRequestSchools,
} from "../server/utils/schoolScope";

type Event = Parameters<typeof mayUseSchool>[0];
function eventFor(pathname: string, context: Record<string, unknown> = {}) {
  return ({
    url: new URL(`http://akoma.localhost${pathname}`),
    context,
  }) as unknown as Event;
}
const [A, B] = ["school-a", "school-b"];

beforeEach(() => {
  vi.stubGlobal("listTenantInstitutions", async () => [
    { id: A },
    { id: B },
  ]);
});

describe("the schools of a request", () => {
  it("limits a member of one school to it", async () => {
    const event = eventFor("/api/learners");
    setRequestSchools(event, {
      institution_ids: [A],
    });
    expect(mayUseSchool(event, A)).toBe(true);
    expect(mayUseSchool(event, B)).toBe(false);
    expect(await listAllowedInstitutions(event, "t")).toEqual([
      { id: A },
    ]);
    expect(await hasEverySchool(event, "t")).toBe(false);
    await expect(requireEverySchool(event, "t")).rejects.toMatchObject({ status: 403, statusText: "EVERY_SCHOOL_NEEDED" });
  });

  it("gives a tenant administrator, and a member of all schools, every school", async () => {
    for (const schools of [
      null,
      [A, B],
    ]) {
      const event = eventFor("/api/learners");
      setRequestSchools(event, { institution_ids: schools });
      expect(mayUseSchool(event, B)).toBe(true);
      await expect(requireEverySchool(event, "t")).resolves.toBeUndefined();
    }
  });

  it("shows nothing when somebody is signed in but their schools are unknown", () => {
    expect(requestSchools(eventFor("/api/learners", {
      auditActor: { id: "u", name: "Ama" },
    }))).toEqual([]);
    expect(requestSchools(eventFor("/api/learners"))).toBeNull();
  });

  it("leaves family pages to the link on the learner's record", () => {
    const event = eventFor("/api/family/learners");
    setRequestSchools(event, {
      institution_ids: [A],
    });
    expect(requestSchools(event)).toBeNull();
    const lookalike = eventFor("/api/familyx/learners");
    setRequestSchools(lookalike, {
      institution_ids: [A],
    });
    expect(requestSchools(lookalike)).toEqual([A]);
  });
});

describe("calls to the services", () => {
  it("always say which schools they are for", () => {
    const source = readFileSync(join(import.meta.dirname, "../server/utils/services.ts"), "utf8");
    expect(source).toContain("[SCHOOL_SCOPE_HEADER]: formatSchoolScope(requestSchools(event))");
  });
});
