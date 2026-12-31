import type { SchoolRecords, SetupInput, SetupKey } from "../app/utils/setupSheets";
import { afterEach, describe, expect, it, vi } from "vitest";
import { computed, ref } from "vue";
import * as sheets from "../app/utils/setupSheets";
import en from "../i18n/locales/en.json";

type Request = { method: string; path: string; body: Record<string, any> };

function words(key: string): string {
  const value = key.split(".").reduce<unknown>((part, step) => (part as Record<string, unknown> | undefined)?.[step], en);
  return typeof value === "string"
    ? value
    : key;
}

const requests: Request[] = [];
const breaks = vi.fn(async (_previous: string, _next: string) => true);

/** Answers like the portal: every new entry gets an id made of its list and code. */
async function serve(path: string, options: { method: string; body: Record<string, any> }, refuse: (request: Request) => unknown) {
  const request = { path, ...options };
  requests.push(request);
  const problem = refuse(request);
  if (problem) throw problem;
  const { body } = request;
  if (path === "/api/people/invitations") {
    const refused = body.items.flatMap((item: { name: string; email: string }, index: number) => item.email.startsWith("taken")
      ? [
          { index, name: item.name, code: "ALREADY_MEMBER" },
        ]
      : []);
    return {
      data: { invited: body.items.length - refused.length, refused },
    };
  }
  if (path === "/api/admin/institutions") {
    return {
      data: {
        ...body,
        id: "school-id",
        campuses: [
          { id: "main-id", is_main: true },
        ],
      },
    };
  }
  if (Array.isArray(body.items)) {
    return {
      data: body.items.map((item: { code: string; name: string }) => ({ ...item, id: `id-${item.code}` })),
    };
  }
  return {
    data: {
      ...body,
      id: path.endsWith("/campuses/main-id")
        ? "main-id"
        : `id-${body.code ?? body.name}`,
    },
  };
}

async function load(refuse: (request: Request) => unknown = () => null) {
  requests.length = 0;
  breaks.mockClear();
  for (const [name, value] of Object.entries({
    ...sheets,
    ref,
    computed,
    useI18n: () => ({ t: words }),
    useServerToast: () => ({
      describeError: (error: { description?: string }) => ({ description: error.description ?? "failed" }),
    }),
    usePeriodBreaks: () => ({ confirmNoBreak: breaks }),
    $fetch: (path: string, options: { method: string; body: Record<string, any> }) => serve(path, options, refuse),
  })) {
    vi.stubGlobal(name, value);
  }
  return (await import("../app/composables/useSetupImport")).useSetupImport();
}

const empty = {
  institution: null,
  years: [],
  levels: [],
  programmes: [],
  courses: [],
  houses: [],
  classes: [],
  staff: [],
} as SchoolRecords;
const school = {
  name: "Akoma Learning Centre",
  code: "ALC",
  type: words("settings.schools.types.basic"),
  education_system: words("settings.schools.systems.ghana.label"),
  calendar_structure: words("settings.schools.calendars.terms"),
  locale: words("setup.languages.en"),
  currency: "GHS",
  timezone: "Africa/Accra",
};
const file: Partial<Record<SetupKey, Record<string, string>[]>> = {
  school: [school],
  campuses: [
    { code: "ACC", name: "Accra" },
    { code: "TMA", name: "Tema" },
  ],
  years: [
    {
      name: "2026/27",
      starts_on: "01/09/2026",
      ends_on: "31/07/2027",
      is_current: "Yes",
    },
  ],
  terms: [
    {
      academic_year_id: "2026/27",
      name: "Term 2",
      starts_on: "11/01/2027",
      ends_on: "09/04/2027",
    },
    {
      academic_year_id: "2026/27",
      name: "Term 1",
      starts_on: "01/09/2026",
      ends_on: "18/12/2026",
    },
  ],
  levels: [
    {
      code: "B1",
      name: "Basic 1",
      stage: words("settings.schools.stageNames.generic.primary"),
    },
  ],
  classes: [
    {
      code: "B1-A",
      name: "Basic 1 A",
      academic_year_id: "2026/27",
      level_id: "Basic 1",
      campus_id: "Tema",
    },
  ],
  staff: [
    { name: "Kofi Owusu", email: "kofi@akoma.localhost", role: "Teacher" },
  ],
};

const OTHER = "0190f2b4-7c1a-7d3e-8f00-000000000091";

function plan(rows = file) {
  const inputs = Object.entries(rows).map(([key, lines]): SetupInput => ({
    key: key as SetupKey,
    rows: lines.map((cells, index) => ({ row: index + 6, cells })),
  }));
  return sheets.planSetup(inputs, empty, {
    words,
    dateOrder: "day",
    periodKind: "term",
    schools: [
      { id: OTHER, name: "Akoma Nursery", code: "ANUR" },
    ],
  });
}

afterEach(() => vi.useRealTimers());

describe("saving a new school", () => {
  it("has a file without problems", () => {
    expect(plan().flatMap(entry => entry.issues.map(issue => [entry.sheet, issue]))).toEqual([]);
  });

  it("saves each sheet after the ones it refers to, with their ids", async () => {
    const { save, outcomes } = await load();
    const entries = plan();
    expect(await save(entries, empty, "term")).toBe("school-id");
    expect(requests.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "POST /api/admin/institutions",
      // A new school comes with a main campus: the first one of the file is that one.
      "PUT /api/admin/institutions/school-id/campuses/main-id",
      "POST /api/admin/institutions/school-id/campuses",
      "POST /api/academics/years",
      "POST /api/academics/years/id-2026/27/status",
      "POST /api/academics/levels",
      "POST /api/academics/classes",
      "POST /api/people/invitations",
    ]);
    const body = (path: string) => requests.find(request => request.path === path)!.body;
    expect(body("/api/admin/institutions").stages).toEqual(["primary"]);
    expect(requests[1]!.body).toMatchObject({ code: "ACC", is_main: true });
    expect(body("/api/academics/years").periods.map((term: { name: string }) => term.name)).toEqual(["Term 1", "Term 2"]);
    expect(body("/api/academics/classes")).toMatchObject({
      institution_id: "school-id",
      items: [
        { academic_year_id: "id-2026/27", level_id: "id-B1", campus_id: "id-TMA" },
      ],
    });
    expect([
      ...outcomes.value.values(),
    ]).toEqual(entries.map(() => ""));
  });

  it("stops when the school itself is refused", async () => {
    const { save, outcomes } = await load(({ path }) => path === "/api/admin/institutions" && { description: "Code in use" });
    expect(await save(plan(), empty, "term")).toBeNull();
    expect(requests).toHaveLength(1);
    expect(outcomes.value.get("school:6")).toBe("Code in use");
  });

  it("goes on after a failure, but not with rows that need what failed", async () => {
    const { save, outcomes } = await load(({ path }) => path === "/api/academics/levels" && { description: "No" });
    await save(plan(), empty, "term");
    expect(outcomes.value.get("levels:6")).toBe("No");
    expect(outcomes.value.get("classes:6")).toBe(en.setup.issues.depends_row);
    expect(outcomes.value.get("staff:6")).toBe("");
    expect(requests.some(({ path }) => path === "/api/academics/classes")).toBe(false);
  });

  it("sends at most 50 entries together", async () => {
    const { save } = await load();
    await save(plan({
      school: [school],
      subjects: Array.from({ length: 120 }, (_, index) => ({ code: `S${index}`, name: `Subject ${index}` })),
    }), empty, "term");
    expect(requests.filter(({ path }) => path === "/api/academics/courses").map(({ body }) => body.items.length)).toEqual([50, 50, 20]);
  });

  it("invites everyone in one request and says who was refused", async () => {
    const { save, outcomes } = await load();
    const [person] = file.staff!;
    await save(plan({
      ...file,
      staff: [
        person!,
        { ...person!, email: "taken@akoma.localhost" },
      ],
    }), empty, "term");
    expect(requests.filter(({ path }) => path === "/api/people/invitations").map(({ body }) => body.items.length)).toEqual([2]);
    expect(outcomes.value.get("staff:6")).toBe("");
    expect(outcomes.value.get("staff:7")).toBe(en.apiErrors.ALREADY_MEMBER);
  });

  it("gives staff the school of the file, which has no id before it is saved", async () => {
    const { save } = await load();
    const [person] = file.staff!;
    await save(plan({
      ...file,
      staff: [
        person!,
        { ...person!, email: "esi@akoma.localhost", institution_ids: "All schools" },
      ],
    }), empty, "term");
    expect(requests.at(-1)!.body.items.map((item: { institution_ids: string[] }) => item.institution_ids)).toEqual([
      ["school-id"],
      ["school-id", OTHER],
    ]);
  });

  it("waits when invitations go too fast, then sends the same one again", async () => {
    vi.useFakeTimers();
    let refusals = 1;
    const { save, outcomes } = await load(({ path }) => path === "/api/people/invitations" && refusals-- > 0 && { status: 429 });
    const saving = save(plan(), empty, "term");
    await vi.advanceTimersByTimeAsync(61_000);
    await saving;
    expect(requests.filter(({ path }) => path === "/api/people/invitations")).toHaveLength(2);
    expect(outcomes.value.get("staff:6")).toBe("");
  });
});

it("asks about terms without a vacation, and stops at a no", async () => {
  const { confirmBreaks } = await load();
  expect(await confirmBreaks(plan(), empty)).toBe(true);
  expect(breaks).not.toHaveBeenCalled();
  breaks.mockResolvedValueOnce(false);
  const close = plan({
    ...file,
    terms: [
      { ...file.terms![0]!, starts_on: "19/12/2026" },
      file.terms![1]!,
    ],
  });
  expect(await confirmBreaks(close, empty)).toBe(false);
  expect(breaks).toHaveBeenCalledWith("Term 1", "Term 2");
});
