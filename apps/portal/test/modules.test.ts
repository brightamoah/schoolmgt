import type { Institution } from "@athena/contracts";
import { moduleKeySchema } from "@athena/contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { limitToModuleSchools, requireModuleHere } from "../server/utils/modules";

function school(id: string, off: string[] = []) {
  return ({
    id,
    modules: moduleKeySchema.options.filter(key => !off.includes(key)),
  }) as Institution;
}
const schools = [
  school("a"),
  school("b", ["fees"]),
];

type Event = Parameters<typeof limitToModuleSchools>[0];
function request(path: string, mine: string[] | null): Event {
  return {
    url: new URL(path, "https://akoma.example"),
    context: { schools: mine },
  } as unknown as Event;
}

beforeEach(() => {
  vi.stubGlobal("requestSchools", (event: Event) => event.context.schools);
  vi.stubGlobal("listTenantInstitutions", async () => schools);
});

describe("a part of the system that is off", () => {
  it("takes its school out of the request, also for people with every school", async () => {
    const event = request("/api/fees/invoices/1/cancel", null);
    await limitToModuleSchools(event, "tenant");
    expect(event.context.schools).toEqual(["a"]);
  });

  it("is refused when none of the person's schools use it", async () => {
    await expect(limitToModuleSchools(request("/api/fees/overview", ["b"]), "tenant"))
      .rejects
      .toMatchObject({ status: 403, statusText: "MODULE_OFF" });
  });

  it("changes nothing for other parts, or where every school uses it", async () => {
    const other = request("/api/learners/1", null);
    await limitToModuleSchools(other, "tenant");
    expect(other.context.schools).toBeNull();
    const used = request("/api/attendance/day", null);
    await limitToModuleSchools(used, "tenant");
    expect(used.context.schools).toBeNull();
  });

  it("is refused for the school that is asked for", () => {
    expect(() => requireModuleHere(request("/api/fees/overview", null), schools[1]!)).toThrow();
    expect(() => requireModuleHere(request("/api/fees/overview", null), schools[0]!)).not.toThrow();
    expect(() => requireModuleHere(request("/api/family/learners/1/invoices", null), schools[1]!)).toThrow();
  });
});
