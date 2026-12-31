import type { SchoolRecords, SetupInput, SetupKey } from "../app/utils/setupSheets";
import { describe, expect, it } from "vitest";
import { placeWords } from "../app/utils/places";
import { LATER, planSetup, setupCells, setupKeys, setupSheets } from "../app/utils/setupSheets";
import en from "../i18n/locales/en.json";

const id = (n: number) => `01900000-0000-7000-8000-0000000000${String(n).padStart(2, "0")}`;
const SCHOOL = id(1);
const OTHER = {
  id: id(91),
  name: "Akoma Nursery",
  code: "ANUR",
};

function words(key: string): string {
  const place = placeWords(key, "en");
  if (place) return place;
  const value = key.split(".").reduce<unknown>((part, step) => (part as Record<string, unknown> | undefined)?.[step], en);
  return typeof value === "string"
    ? value
    : key;
}

const address = {
  address_line1: null,
  address_line2: null,
  city: null,
  region: null,
  district: null,
  postal_code: null,
  country_code: "GH",
};
const records = {
  institution: {
    id: id(1),
    name: "Akoma Learning Centre",
    code: "ALC",
    type: "basic",
    education_system: "ghana",
    stages: ["primary"],
    level_term: "class",
    group_term: "stream",
    subject_term: "subject",
    ownership: null,
    gender_policy: null,
    boarding: null,
    registration_number: null,
    calendar_structure: "terms",
    status: "active",
    timezone: "Africa/Accra",
    currency: "GHS",
    locale: "en",
    email: null,
    phone: null,
    website: null,
    ...address,
    created_at: "2026-01-01T00:00:00Z",
    campuses: [
      {
        id: id(2),
        institution_id: id(1),
        name: "Main campus",
        code: "MAIN",
        is_main: true,
        status: "active",
        timezone: null,
        phone: null,
        ...address,
        created_at: "2026-01-01T00:00:00Z",
      },
    ],
  },
  years: [
    {
      id: id(3),
      institution_id: id(1),
      name: "2026/27",
      starts_on: "2026-09-01",
      ends_on: "2027-07-31",
      status: "active",
      class_count: 1,
      periods: [
        {
          id: id(4),
          academic_year_id: id(3),
          kind: "term",
          name: "Term 1",
          sequence: 1,
          starts_on: "2026-09-01",
          ends_on: "2026-12-18",
          status: "active",
        },
      ],
    },
    {
      id: id(5),
      institution_id: id(1),
      name: "2025/26",
      starts_on: "2025-09-01",
      ends_on: "2026-07-31",
      status: "closed",
      class_count: 0,
      periods: [],
    },
  ],
  levels: [
    {
      id: id(6),
      institution_id: id(1),
      code: "B1",
      name: "Basic 1",
      sequence: 1,
      age_from: 6,
      age_to: 7,
      stage: "primary",
      external_exam: null,
      is_active: true,
    },
  ],
  programmes: [],
  courses: [],
  houses: [],
  classes: [
    {
      id: id(7),
      institution_id: id(1),
      academic_year_id: id(3),
      level_id: id(6),
      programme_id: null,
      campus_id: id(2),
      code: "B1-A",
      name: "Basic 1 A",
      capacity: 30,
      room: null,
      status: "active",
      teachers: [],
      subject_teachers: [],
    },
  ],
  staff: [
    {
      email: "ama@akoma.localhost",
      name: "Ama",
      role: "teacher",
      institution_ids: [SCHOOL],
    },
    {
      email: "esi@akoma.localhost",
      name: "Esi",
      role: "teacher",
      institution_ids: [OTHER.id],
    },
  ],
} as unknown as SchoolRecords;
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

function plan(sheets: Partial<Record<SetupKey, Record<string, string>[]>>, from = records) {
  const inputs = Object.entries(sheets).map(([key, rows]): SetupInput => ({
    key: key as SetupKey,
    rows: rows.map((cells, index) => ({ row: index + 6, cells })),
  }));
  return planSetup(inputs, from, {
    words,
    dateOrder: "day",
    periodKind: "term",
    schools: [OTHER],
  });
}
function brief(sheets: Parameters<typeof plan>[0], from = records) {
  return plan(sheets, from)
    .map(entry => [
      entry.sheet,
      entry.state,
      ...entry.changes,
      ...entry.issues.map(issue => `${issue.column}:${issue.problem}`),
    ]);
}

describe("the sheets", () => {
  it("have words for everything they show", () => {
    for (const sheet of Object.values(setupSheets)) {
      const keys = [
        sheet.name,
        sheet.about,
        ...sheet.columns.flatMap(column => [
          column.label,
          column.hint,
          column.help,
          ...(column.options ?? []).map(option => column.words!(option)),
        ]),
      ].filter(key => key !== undefined);
      expect(keys.filter(key => words(key) === key)).toEqual([]);
    }
  });

  it("only refer to sheets that come before them", () => {
    for (const [index, key] of setupKeys.entries()) {
      for (const column of setupSheets[key].columns) {
        if (column.sheet) expect(setupKeys.indexOf(column.sheet)).toBeLessThan(index);
      }
    }
  });
});

describe("a file that comes back unchanged", () => {
  it("changes nothing", () => {
    const sheets = Object.fromEntries(setupKeys.map(key => [
      key,
      setupCells(key, records, words),
    ]));
    expect(new Set(plan(sheets).map(entry => entry.state))).toEqual(new Set(["same"]));
    // Closed years cannot change, so they are not in the file.
    expect(sheets.years).toHaveLength(1);
  });
});

describe("rows", () => {
  it("update what is filled in and different, and keep the rest", () => {
    const [entry] = plan({
      levels: [
        { code: "b1", name: "Primary 1", age_from: "" },
      ],
    });
    expect(entry).toMatchObject({
      state: "changed",
      id: id(6),
      changes: ["name"],
    });
    expect(entry!.body).toMatchObject({
      code: "B1",
      name: "Primary 1",
      age_from: 6,
      stage: "primary",
    });
  });

  it("say what is missing, wrong or used twice", () => {
    expect(brief({
      levels: [
        { code: "B 2", name: "Basic 2" },
        { code: "B3" },
        {
          code: "B4",
          name: "Basic 4",
          stage: "Moon",
          age_from: "9",
          age_to: "8",
        },
        { code: "B5", name: "Basic 5", age_from: "nine" },
        { code: "B6", name: "Basic 6" },
        { code: "b6", name: "Basic six" },
      ],
    })).toEqual([
      ["levels", "blocked", "code:code"],
      ["levels", "blocked", "name:required"],
      [
        "levels",
        "blocked",
        "stage:unknown",
        "age_to:order",
      ],
      ["levels", "blocked", "age_from:invalid"],
      ["levels", "new"],
      ["levels", "blocked", "code:repeated"],
    ]);
  });

  it("find entries of the same file, of the school, and ones that need fixing", () => {
    const entries = plan({
      levels: [
        { code: "B2", name: "Basic 2" },
        { code: "B 3", name: "Basic 3" },
        { code: "B1", name: "Primary 1" },
      ],
      classes: [
        {
          code: "B2-A",
          name: "Basic 2 A",
          academic_year_id: "2026/27",
          level_id: "Basic 2",
          campus_id: "main",
        },
        {
          code: "B3-A",
          name: "Basic 3 A",
          academic_year_id: "2026/27",
          level_id: "Basic 3",
        },
        { code: "B9-A", name: "Basic 9 A", academic_year_id: "2030/31" },
        {
          code: "B1-A",
          name: "Basic 1 A",
          academic_year_id: "2026/27",
          level_id: "Primary 1",
        },
      ],
    }).filter(entry => entry.sheet === "classes");
    expect(entries.map(entry => [
      entry.state,
      ...entry.issues.map(issue => issue.problem),
    ])).toEqual([
      ["new"],
      ["blocked", "depends"],
      ["blocked", "unknown"],
      ["same"],
    ]);
    expect(entries[0]!.references).toEqual({ academic_year_id: "2026/27", level_id: "b2", campus_id: "main" });
  });
});

it("still knows a renamed entry by its old name, unless something else has that name now", () => {
  const classes = [
    {
      code: "B1-A",
      name: "Basic 1 A",
      academic_year_id: "2026/27",
      level_id: "Basic 1",
    },
  ];
  const link = (levels: Record<string, string>[]) => plan({ levels, classes }).find(entry => entry.sheet === "classes")!;
  expect(link([
    { code: "B1", name: "Primary One" },
  ])).toMatchObject({
    state: "same",
    references: { level_id: "b1" },
  });
  expect(link([
    { code: "B1", name: "Primary One" },
    { code: "B2", name: "Basic 1" },
  ]))
    .toMatchObject({
      state: "changed",
      changes: ["level_id"],
      references: { level_id: "b2" },
    });
});

describe("the calendar", () => {
  const term = (name: string, starts_on: string, ends_on: string, year = "2026/27") => ({
    academic_year_id: year,
    name,
    starts_on,
    ends_on,
  });

  it("keeps terms inside their year and apart from each other", () => {
    expect(brief({
      terms: [
        term("Term 2", "11/01/2027", "09/04/2027"),
        term("Term 3", "01/04/2027", "30/06/2027"),
        term("Term 4", "01/07/2027", "31/08/2027"),
        term("Extra", "01/12/2026", "05/01/2027"),
      ],
    })).toEqual([
      ["terms", "blocked", "starts_on:overlap"],
      ["terms", "blocked", "starts_on:overlap"],
      ["terms", "blocked", "starts_on:outside_year"],
      ["terms", "blocked", "starts_on:overlap"],
    ]);
  });

  it("notices stored terms outside new dates, and closed years", () => {
    expect(brief({
      years: [
        { name: "2026/27", starts_on: "01/10/2026", ends_on: "31/07/2027" },
      ],
    })).toEqual([
      [
        "years",
        "blocked",
        "starts_on",
        "null:year_change",
      ],
    ]);
    expect(brief({
      years: [
        { name: "2025/26", starts_on: "02/09/2025", ends_on: "31/07/2026" },
      ],
    })).toEqual([
      [
        "years",
        "blocked",
        "starts_on",
        "null:closed",
      ],
    ]);
  });

  it("never closes the current year, and starts the first one of a new school", () => {
    const next = {
      name: "2027/28",
      starts_on: "01/09/2027",
      ends_on: "31/07/2028",
      is_current: "Yes",
    };
    expect(brief({
      years: [next],
    })).toEqual([
      ["years", "blocked", "is_current:current"],
    ]);
    expect(brief({
      years: [
        next,
        { ...next, name: "2028/29" },
      ],
    }, empty)).toEqual([
      ["years", "new"],
      ["years", "blocked", "is_current:current"],
    ]);
  });
});

describe("campuses", () => {
  it("keep one main campus", () => {
    expect(brief({
      campuses: [
        { code: "MAIN", name: "Main campus", is_main: "No" },
      ],
    })).toEqual([
      [
        "campuses",
        "blocked",
        "is_main",
        "is_main:main_campus",
      ],
    ]);
    expect(brief({
      campuses: [
        { code: "MAIN", name: "Main campus", is_main: "No" },
        { code: "ELG", name: "East Legon", is_main: "Yes" },
        { code: "TMA", name: "Tema", is_main: "Yes" },
      ],
    })).toEqual([
      ["campuses", "same"],
      ["campuses", "new"],
      ["campuses", "blocked", "is_main:main_campus"],
    ]);
  });
});

it("invites only people who are not here, and says when their role differs", () => {
  const entries = plan({
    staff: [
      { name: "Ama", email: "AMA@akoma.localhost", role: "Bursar" },
      { name: "Kofi Owusu", email: "kofi@akoma.localhost", role: "Teacher" },
    ],
  });
  expect(entries.map(entry => [entry.state, entry.note])).toEqual([
    ["same", "other_role"],
    ["new", null],
  ]);
});

describe("the schools of new staff", () => {
  const schoolsOf = (cell?: string, from = records) => {
    const [entry] = plan({
      staff: [
        {
          name: "Kofi Owusu",
          email: "kofi@akoma.localhost",
          role: "Teacher",
          ...(cell === undefined
            ? {}
            : { institution_ids: cell }),
        },
      ],
    }, from).filter(item => item.sheet === "staff");
    return entry!.issues.length > 0
      ? entry!.issues
      : entry!.body.institution_ids;
  };

  it("are the school of the file when nothing is chosen, also in a file without the column", () => {
    expect(schoolsOf()).toEqual([LATER]);
    expect(schoolsOf("")).toEqual([LATER]);
    expect(schoolsOf("This school")).toEqual([LATER]);
    expect(schoolsOf(undefined, empty)).toEqual([LATER]);
  });

  it("can be another school, several or all", () => {
    expect(schoolsOf(OTHER.name)).toEqual([OTHER.id]);
    expect(schoolsOf(`this school, ${OTHER.code}`)).toEqual([LATER, OTHER.id]);
    expect(schoolsOf("All schools")).toEqual([LATER, OTHER.id]);
  });

  it("must be known", () => {
    expect(schoolsOf("This school, Nowhere")).toEqual([
      { column: "institution_ids", problem: "unknown" },
    ]);
  });

  it("says when somebody only works at another school", () => {
    expect(plan({
      staff: [
        { name: "Esi", email: "esi@akoma.localhost", role: "Teacher" },
      ],
    }).map(entry => [entry.state, entry.note])).toEqual([
      ["same", "other_school"],
    ]);
  });
});
