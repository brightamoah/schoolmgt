import type { SchoolRecords, SetupKey } from "../app/utils/setupSheets";
import { Buffer } from "node:buffer";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { institutionTypeSchema, isoWeekday } from "@athena/contracts";
import { beforeAll, describe, expect, it } from "vitest";
import { readSheetRow, sheetColumns } from "../app/utils/learnerSheet";
import { planSetup } from "../app/utils/setupSheets";
import { buildWorkbook, workbookParts } from "../app/utils/workbookWriter";
import { emptyTemplate, expectedResults, inputsOf, learnerCells, mistakesWorkbook, sampleWorkbook, text } from "./sampleSchools/build";
import { sampleSchools } from "./sampleSchools/data";

/** `pnpm samples` runs this file in the mode `write`, which saves the files it otherwise checks. */
const writing = import.meta.env.MODE === "write";
const folder = join(import.meta.dirname, "../../../docs/testing/test-data");

const records: SchoolRecords = {
  institution: null,
  years: [],
  levels: [],
  programmes: [],
  courses: [],
  houses: [],
  classes: [],
  staff: [],
};
/** A tenant without a school sees Ghana's stage names, like the template. */
function words(key: string) {
  const ghana = key.replace("stageNames.generic", "stageNames.ghana");
  return text(ghana) === ghana
    ? text(key)
    : text(ghana);
}

/** The text of every file inside a zip. */
function unzip(file: Buffer): Map<string, string> {
  const parts = new Map<string, string>();
  for (let at = 0; file.readUInt32LE(at) === 0x04034B50;) {
    const size = file.readUInt32LE(at + 18);
    const name = at + 30;
    const start = name + file.readUInt16LE(at + 26) + file.readUInt16LE(at + 28);
    parts.set(
      file.toString("utf8", name, name + file.readUInt16LE(at + 26)),
      inflateRawSync(file.subarray(start, start + size)).toString("utf8"),
    );
    at = start + size;
  }
  return parts;
}

async function check(name: string, workbook: Parameters<typeof buildWorkbook>[0]) {
  const path = join(folder, name);
  if (writing) writeFileSync(path, Buffer.from(await (await buildWorkbook(workbook)).arrayBuffer()));
  expect(existsSync(path)).toBe(true);
  const saved = unzip(readFileSync(path));
  const expected = workbookParts(workbook);
  expect([
    ...saved.keys(),
  ]).toEqual([
    ...expected.keys(),
  ]);
  for (const [part, content] of expected) expect(saved.get(part) === content, part).toBe(true);
}

let template: Awaited<ReturnType<typeof emptyTemplate>>;
beforeAll(async () => {
  template = await emptyTemplate();
});

it("covers every type of school", () => {
  expect(sampleSchools.map(school => school.sheets.school[0].type).sort()).toEqual([...institutionTypeSchema.options].sort());
});

describe.each(sampleSchools)("$slug", (school) => {
  const plan = () => planSetup(inputsOf(sampleWorkbook(template, school, words)), records, {
    words,
    dateOrder: "day",
    periodKind: "term",
    schools: [],
  });

  it("can be set up without a single row to fix", () => {
    const entries = plan();
    expect(entries.filter(entry => entry.state !== "new").map(entry => [entry.sheet, entry.name, entry.issues])).toEqual([]);
    expect(entries).toHaveLength(Object.values(school.sheets).flat().length);
  });

  it("can be brought back once the school has its own system's words", () => {
    const own = (key: string) => {
      const named = key.replace("stageNames.generic", `stageNames.${school.sheets.school[0].education_system}`);
      return text(named) === named
        ? text(key)
        : text(named);
    };
    const entries = planSetup(inputsOf(sampleWorkbook(template, school, words)), records, {
      words: own,
      dateOrder: "day",
      periodKind: "term",
      schools: [],
    });
    expect(entries.flatMap(entry => entry.issues.map(issue => [entry.name, issue]))).toEqual([]);
  });

  it("has learners the import accepts, in classes with room", () => {
    const ids = (key: SetupKey) => (school.sheets[key] ?? []).map((item, index) => ({
      id: `01900000-0000-7000-8000-${String(index).padStart(12, "0")}`,
      name: item.name!,
      code: item.code!,
    }));
    const context = {
      dateOrder: "day" as const,
      admissionDate: "2026-09-07",
      phoneCountry: school.sheets.school[0].country_code!,
      classes: ids("classes"),
      houses: ids("houses"),
      countries: new Map([
        ["ghana", "GH"],
        ["nigeria", "NG"],
        ["kenya", "KE"],
        ["cote d ivoire", "CI"],
      ]),
      choiceLabel: (_: string, value: string) => value,
    };
    const learners = learnerCells(school) as Record<string, string>[];
    const read = learners.map((cells, index) => readSheetRow(sheetColumns.map(column => cells[column] ?? ""), index, sheetColumns, context));
    expect(read.flatMap(row => row.issues.map(issue => [row.name, issue]))).toEqual([]);
    expect(new Set(learners.map(item => `${item.first_name} ${item.last_name} ${item.date_of_birth}`)).size).toBe(learners.length);
    for (const item of school.sheets.classes!) expect(school.learners[item.name!], item.name).toBeLessThanOrEqual(Number(item.capacity));
  });

  it("has a register day on a weekday of the term with the marks", () => {
    const term = school.sheets.terms!.find(item => item.name === school.marks.term && item.starts_on! <= school.registerDay && item.ends_on! >= school.registerDay);
    expect(term).toBeDefined();
    expect(isoWeekday(school.registerDay)).toBeLessThan(6);
    expect(school.sheets.subjects!.map(item => item.name)).toContain(school.marks.course);
    expect(school.learners[school.marks.className]).toBeGreaterThanOrEqual(4);
  });

  it("has an up-to-date Excel file (run `pnpm samples` when this fails)", async () => {
    await check(`${school.slug}.xlsx`, sampleWorkbook(template, school, words));
  });
});

it("has an up-to-date file with mistakes (run `pnpm samples` when this fails)", async () => {
  await check("learners-with-mistakes.xlsx", mistakesWorkbook(template, sampleSchools.find(school => school.slug === "nhyira")!, words));
});

it("has an up-to-date list of expected results (run `pnpm samples` when this fails)", () => {
  const path = join(folder, "README.md");
  if (writing) writeFileSync(path, expectedResults(sampleSchools));
  expect(readFileSync(path, "utf8").replaceAll("\r\n", "\n")).toBe(expectedResults(sampleSchools));
});
