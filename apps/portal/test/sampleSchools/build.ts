import type { SetupInput, SetupKey } from "../../app/utils/setupSheets";
import type { TemplateWorkbook } from "../../app/utils/workbookWriter";
import type { SampleSchool } from "./data";
import { buildClassResults, formatMoney, GRADING_PRESETS, roundTo, toMinorUnits } from "@athena/contracts";
import { vi } from "vitest";
import { computed, ref } from "vue";
import * as learnerSheet from "../../app/utils/learnerSheet";
import * as places from "../../app/utils/places";
import * as setup from "../../app/utils/setupSheets";
import en from "../../i18n/locales/en.json";
import { adults, people } from "./data";

type Cells = Record<string, string>;

export function text(key: string, values: Record<string, unknown> = {}): string {
  const place = places.placeWords(key, "en");
  if (place) return place;
  const found = key.split(".").reduce<unknown>((part, step) => (part as Cells | undefined)?.[step], en);
  return typeof found === "string"
    ? found.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""))
    : key;
}

/** The app's own template, made by the code behind "Download the template" for a tenant without a school. */
export async function emptyTemplate(): Promise<TemplateWorkbook> {
  let made: TemplateWorkbook | undefined;
  const { stageNames } = en.settings.schools;
  for (const [name, value] of Object.entries({
    ...learnerSheet,
    ...places,
    ...setup,
    computed,
    ref,
    useI18n: () => ({
      t: text,
      locale: ref("en"),
    }),
    useUserSession: () => ({
      user: ref({ role: "tenant_admin" }),
    }),
    usePermissions: () => ({
      can: () => true,
    }),
    useCurrentInstitution: () => ({
      current: ref<unknown>(null),
      institutions: ref([]),
    }),
    useSchoolForm: () => ({
      defaults: () => ({}),
      toBody: () => ({}),
      stageName: (system: keyof typeof stageNames, stage: string) =>
        (stageNames[system] as Cells)[stage] ?? (stageNames.generic as Cells)[stage]!,
    }),
    useExcel: () => ({
      save: (workbook: TemplateWorkbook) => {
        made = workbook;
      },
    }),
  })) {
    vi.stubGlobal(name, value);
  }
  const { useOptionWords } = await import("../../app/composables/useOptionWords");
  vi.stubGlobal("useOptionWords", useOptionWords);
  const { useLearnerSheet } = await import("../../app/composables/useLearnerSheet");
  vi.stubGlobal("useLearnerSheet", useLearnerSheet);
  const { useSetupSheets } = await import("../../app/composables/useSetupSheets");
  await useSetupSheets().downloadAll({
    institution: null,
    years: [],
    levels: [],
    programmes: [],
    courses: [],
    houses: [],
    classes: [],
    staff: [],
  });
  return made!;
}

/** Contract values as the words of the template's dropdowns, so Excel accepts every cell. */
export function sheetCells(school: SampleSchool, key: SetupKey, words: setup.Words): Cells[] {
  return (school.sheets[key] ?? []).map(row => Object.fromEntries(setup.setupSheets[key].columns.map((column) => {
    const value = row[column.key] ?? "";
    if (value && column.kind === "choice") {
      return [
        column.key,
        words(column.words!(value)),
      ];
    }
    return [
      column.key,
      value && column.kind === "yesno"
        ? words(`common.${value}`)
        : value,
    ];
  })));
}

/** The same learners every time: names, ages, houses and guardians follow from their place in the list. */
export function learnerCells(school: SampleSchool): Cells[] {
  const { female, male, last, phone, nationality } = people[school.names];
  const [{ type, code, city }] = school.sheets.school;
  const country = new Intl.DisplayNames(["en"], { type: "region" }).of(nationality)!;
  const { houses = [], years, classes } = school.sheets;
  let index = -1;

  return Object.entries(school.learners).flatMap(([className, count], classIndex) => Array.from({ length: count }, (_, place) => {
    index++;
    const isGirl = index % 2 === 0;
    // The first learners of the first two classes are siblings.
    const family = classIndex === 1 && place === 0
      ? 0
      : index;
    const lastName = last[(family * 3 + 1) % last.length]!;
    const year = years!.find(item => item.name === classes!.find(item => item.name === className)!.academic_year_id)!;
    const birthYear = Number(year.starts_on!.slice(0, 4)) - school.ages[className]!;
    const boards = school.boarders > 0 && index % school.boarders === 1;
    const isAdult = adults.has(type!);
    const mother = family % 3 !== 1;
    return {
      first_name: (isGirl
        ? female
        : male)[Math.floor(index / 2) % 10]!,
      last_name: lastName,
      sex: isGirl
        ? "Female"
        : "Male",
      // Before September, so everyone has the age of the class when school starts.
      date_of_birth: `${birthYear}-0${1 + index % 8}-${String(3 + index * 7 % 25).padStart(2, "0")}`,
      admission_number: `${code}-26-${String(index + 1).padStart(3, "0")}`,
      admission_date: year.starts_on!,
      class: className,
      residency: boards
        ? "Boarding"
        : "Day",
      house: houses.length > 0
        ? houses[index % houses.length]!.name!
        : "",
      nationality: country,
      medical_notes: index === 2
        ? "Allergic to peanuts (test note)"
        : "",
      ...(isAdult && index % 4 !== 0
        ? {}
        : {
            guardian_1_relationship: isAdult
              ? "Sponsor"
              : mother
                ? "Mother"
                : "Father",
            guardian_1_first_name: (mother
              ? female
              : male)[(family + 5) % 10]!,
            guardian_1_last_name: lastName,
            guardian_1_phone: phone(family),
            guardian_1_email: family % 2 === 0
              ? `parent${family + 1}.${school.slug}@example.com`
              : "",
            guardian_1_address: city!,
          }),
    };
  }));
}

/** Rows for Nhyira Basic School that need fixing or change someone, and what the import says about each. */
export function mistakes(school: SampleSchool): { cells: Cells; expect: string }[] {
  const learners = learnerCells(school);
  const [known, changed, taken] = learners as [Cells, Cells, Cells];
  const [new1, new2, new3, new4, new5, new6] = learners.slice(-6).map((item, index): Cells => ({
    first_name: item.first_name!,
    last_name: "Addai",
    sex: item.sex!,
    date_of_birth: "2020-03-0".concat(String(index + 1)),
    admission_number: `NBS-26-10${index + 1}`,
    admission_date: "2026-09-07",
    class: "Basic 1 A",
    residency: "Day",
  })) as [Cells, Cells, Cells, Cells, Cells, Cells];
  return [
    { cells: known, expect: "Already here, nothing to change" },
    {
      cells: { ...changed, guardian_1_phone: "024 000 1999" },
      expect: "Will be updated: the guardian's phone number",
    },
    { cells: new1, expect: "Ready to add" },
    {
      cells: { ...new2, last_name: "" },
      expect: "Needs fixing: the surname is missing",
    },
    {
      cells: { ...new3, class: "Basic 9 Z" },
      expect: "Needs fixing: there is no such class",
    },
    {
      cells: { ...new4, date_of_birth: "2027-01-15" },
      expect: "Needs fixing: born after joining the school",
    },
    {
      cells: {
        ...new5,
        guardian_1_first_name: "Akua",
        guardian_1_last_name: "Addai",
        guardian_1_phone: "12",
      },
      expect: "Needs fixing: the guardian's phone number is not valid",
    },
    {
      cells: { ...new6, admission_number: taken.admission_number! },
      expect: "Needs fixing: a different learner has this admission number",
    },
  ];
}

export function mistakesWorkbook(template: TemplateWorkbook, school: SampleSchool, words: setup.Words): TemplateWorkbook {
  const { guide: _, ...workbook } = sampleWorkbook(template, school, words);
  const fixed = (key: SetupKey) => ({
    values: school.sheets[key]!.map(item => item.name!),
  });
  return {
    ...workbook,
    sheets: workbook.sheets.filter(sheet => sheet.key === "learners").map(sheet => ({
      ...sheet as Extract<typeof sheet, { layout: "table" }>,
      // Alone in its file, so its dropdowns hold the names themselves.
      columns: sheet.columns.map(column => column.key === "class" || column.key === "house"
        ? {
            ...column,
            list: fixed(column.key === "class"
              ? "classes"
              : "houses"),
          }
        : column),
      rows: mistakes(school).map(({ cells }) => cells),
    })),
  };
}

/** The template with one school filled in. */
export function sampleWorkbook(template: TemplateWorkbook, school: SampleSchool, words: setup.Words): TemplateWorkbook {
  const filled = (key: string): Cells[] => key === "learners"
    ? learnerCells(school)
    : sheetCells(school, key as SetupKey, words);
  return {
    ...template,
    color: "2C6C50",
    messages: {
      invalid: text("spreadsheet.checks.invalid"),
      list: text("spreadsheet.checks.list"),
      date: text("spreadsheet.checks.date"),
      number: (min, max) => text("spreadsheet.checks.number", { min, max }),
      code: text("spreadsheet.checks.code"),
      long: max => text("spreadsheet.checks.long", { max }),
    },
    guide: template.guide && {
      ...template.guide,
      title: text("setup.guide.title", { school: school.sheets.school[0].name }),
    },
    sheets: template.sheets.map(sheet => sheet.layout === "form"
      ? { ...sheet, locked: false, values: filled(sheet.key)[0]! }
      : {
          ...sheet,
          locked: false,
          rows: filled(sheet.key),
          // Enough to add to, without making nine large files.
          capacity: Math.min(sheet.capacity, filled(sheet.key).length + 60),
        }),
  };
}

export function inputsOf(workbook: TemplateWorkbook): SetupInput[] {
  return workbook.sheets.filter(sheet => sheet.key !== "learners").map(sheet => ({
    key: sheet.key as SetupKey,
    rows: (sheet.layout === "form"
      ? [sheet.values]
      : sheet.rows).map((cells, index) => ({ row: index + 6, cells: cells as Cells })),
  }));
}

export function expectedMarks({ marks }: SampleSchool) {
  const components = marks.components.map((item, index) => ({
    id: String(index),
    name: item.name,
    kind: "other" as const,
    weight: item.weight,
  }));
  const assessments = marks.components.map((item, index) => ({
    id: String(index),
    course_id: "course",
    component_id: String(index),
    max_score: item.max,
  }));
  const results = buildClassResults({
    components,
    courseIds: ["course"],
    assessments,
    marks: marks.given.flatMap((given, learner) => given.map((mark, index) => ({
      assessment_id: String(index),
      learner_id: String(learner),
      score: typeof mark === "number"
        ? mark
        : null,
      flag: typeof mark === "number"
        ? null
        : mark,
    }))),
    learnerIds: marks.given.map((_, learner) => String(learner)),
    bands: GRADING_PRESETS[marks.preset].bands,
    showPositions: true,
  });
  return {
    rows: marks.given.map((_, index) => {
      const learner = results.learners.find(item => item.learner_id === String(index))!;
      return { ...learner.subjects[0]!, position: learner.position };
    }),
    average: results.subjects[0]!.average!,
  };
}

function table(header: string[], lines: (string | number)[][]): string {
  return [
    header,
    header.map(() => "---"),
    ...lines,
  ].map(line => `| ${line.join(" | ")} |`).join("\n");
}

const day = (iso: string) => iso.split("-").reverse().join("/");
const flags = { absent: "Absent", exempt: "Exempt", incomplete: "Incomplete" };

/** What a tester should see, worked out by the same rules as the app. */
export function expectedResults(schools: SampleSchool[]): string {
  const sections = schools.map((school, number) => {
    const { marks, fees, sheets } = school;
    const [about] = sheets.school;
    const learners = learnerCells(school);
    const boarders = learners.filter(item => item.residency === "Boarding").length;
    const money = (amount: number) => formatMoney(toMinorUnits(amount, about.currency!), about.currency!, "en").replace(/\s/g, " ");
    const { rows, average } = expectedMarks(school);
    const own = learners.filter(item => item.class === marks.className);
    const guardians = new Set(learners.flatMap(item => item.guardian_1_phone ?? []));
    const counts = setup.setupKeys.filter(key => key !== "school" && sheets[key]?.length).map(key => `${text(setup.setupSheets[key].name).toLowerCase()} ${sheets[key]!.length}`);
    const [first, second] = marks.components;
    return `## ${number + 1}. ${about.name}

**Type:** ${text(`settings.schools.types.${about.type}`)} · **Address:** <http://${school.slug}.localhost:3000> · **File:** [${school.slug}.xlsx](${school.slug}.xlsx)

What this one is for:

${school.covers.map(item => `- ${item}.`).join("\n")}

**Rows in the file:** ${counts.join(", ")}. **After the learners:** ${learners.length} learners, ${guardians.size} guardians${boarders
  ? `, ${boarders} boarders`
  : ""}.

${table(["Class", "Learners"], Object.entries(school.learners))}

**Register:** ${marks.className} on ${day(school.registerDay)}. Mark ${own[0]!.first_name} ${own[0]!.last_name} absent, ${own[1]!.first_name} ${own[1]!.last_name} late and everyone else present: ${own.length - 1} of ${own.length} attended, **${roundTo((own.length - 1) / own.length * 100, 1)}%**.

**Marks:** ${marks.course}, ${marks.className}, ${marks.term}. Grading: **${GRADING_PRESETS[marks.preset].name}**. Components: ${first.name} ${first.weight}% and ${second.name} ${second.weight}%.

${table(
  [
    "Learner",
    `${first.name} /${first.max}`,
    `${second.name} /${second.max}`,
    "Total",
    "Grade",
    "Position",
  ],
  rows.map((row, index) => [
    `${own[index]!.first_name} ${own[index]!.last_name}`,
    ...marks.given[index]!.map(mark => typeof mark === "number"
      ? mark
      : flags[mark]),
    `${row.total}${row.complete
      ? ""
      : " (incomplete)"}`,
    row.grade_point === null || marks.preset !== "gpa_4"
      ? row.grade!
      : `${row.grade} (${row.grade_point})`,
    row.position!,
  ]),
)}

Class average: **${average}**. Leave the other learners of the class without marks.

**Fees:** ${money(fees.tuition)} for everyone${fees.boarding
  ? ` and ${money(fees.boarding)} for boarders`
  : ""}. Issued to the whole school: ${learners.length} invoices, **${money(learners.length * fees.tuition + boarders * fees.boarding)}** in total.`;
  });

  return `# Test schools: what to expect

> Made by \`pnpm samples\` from \`apps/portal/test/sampleSchools/data.ts\`. Change it there, not here.

One invented school for each type Athena supports. How to load and test them is in the
[school types guide](../school-types.md). Every person, phone number and address is
made up, and emails end in \`.localhost\` or \`example.com\`, so nothing reaches anyone.

${table(
  [
    "#",
    "School",
    "Type",
    "Education system",
    "Calendar",
    "Currency",
  ],
  schools.map(({ slug, sheets: { school: [about] } }, index) => [
    index + 1,
    `[${about.name}](${slug}.xlsx)`,
    text(`settings.schools.types.${about.type}`),
    text(`settings.schools.systems.${about.education_system}.label`),
    text(`settings.schools.calendars.${about.calendar_structure}`),
    about.currency!,
  ]),
)}

${sections.join("\n\n")}

## A file with mistakes

[learners-with-mistakes.xlsx](learners-with-mistakes.xlsx) is for **Nhyira Basic School**, after its own learners are in. Choose it
at Learners › Import:

${table(["Line", "Learner", "Expect"], mistakes(schools.find(school => school.slug === "nhyira")!).map(({ cells, expect }, index) => [
  index + 6,
  `${cells.first_name} ${cells.last_name}`.trim(),
  expect,
]))}
`;
}
