import type { TemplateWorkbook } from "../app/utils/workbookWriter";
import { describe, expect, it } from "vitest";
import { firstTable, templateForm, templateTable } from "../app/utils/sheetTable";
import { columnLetter, safeSheetName, TEMPLATE_FIRST_ROW, workbookParts } from "../app/utils/workbookWriter";

const workbook: TemplateWorkbook = {
  color: "2C6C50",
  messages: {
    invalid: "Check",
    list: "Choose",
    date: "Date",
    number: (min, max) => `${min}-${max}`,
    code: "Code",
    long: max => `${max}`,
  },
  sheets: [
    {
      layout: "table",
      key: "levels",
      name: "Year's levels",
      title: "Levels",
      description: "",
      columns: [
        {
          key: "code",
          label: "Code",
          type: "code",
          required: true,
          unique: true,
        },
        { key: "name", label: "Name", required: true },
      ],
      rows: [
        { code: "B1", name: "Ama & <Co>" },
      ],
      capacity: 10,
      locked: true,
    },
    {
      layout: "table",
      key: "classes",
      name: "Classes",
      title: "Classes",
      description: "",
      columns: [
        {
          key: "level",
          label: "Level",
          type: "list",
          list: { sheet: "levels", column: "name" },
        },
        {
          key: "sex",
          label: "Sex",
          type: "list",
          list: {
            values: ["Girl", "Boy"],
          },
        },
        { key: "on", label: "On", type: "date" },
      ],
      rows: [
        { level: "Basic 1", sex: "Girl", on: "2026-12-26" },
      ],
      capacity: 10,
    },
  ],
};

describe("workbookParts", () => {
  const parts = workbookParts(workbook);

  it("offers what is typed on another sheet, and fixed answers from a hidden one", () => {
    const book = parts.get("xl/workbook.xml")!;
    expect(book).toContain("'Year''s levels'!$B$6:$B$15");
    expect(book).toContain("Lists!$A$1:$A$2");
    expect(book).toContain("state=\"hidden\"");
    expect(parts.get("xl/worksheets/sheet2.xml")).toContain("<formula1>list_1</formula1>");
  });

  it("escapes text and writes dates as Excel counts them", () => {
    expect(parts.get("xl/worksheets/sheet1.xml")).toContain("Ama &amp; &lt;Co&gt;");
    expect(parts.get("xl/worksheets/sheet2.xml")).toContain("<v>46382</v>");
  });

  it("marks required headings and hides the row of keys", () => {
    const sheet = parts.get("xl/worksheets/sheet1.xml")!;
    expect(sheet).toContain(">Code *<");
    expect(sheet).toMatch(/<row r="5" hidden="1">.*levels\.code/);
  });
});

describe("dates and locked cells", () => {
  const parts = workbookParts(workbook);

  it("writes real dates in cells that accept only dates", () => {
    const sheet = parts.get("xl/worksheets/sheet2.xml")!;
    expect(sheet).toContain("type=\"date\" operator=\"between\"");
    expect(sheet).toMatch(/<c r="C6" s="7"><v>\d+<\/v><\/c>/);
    expect(parts.get("xl/styles.xml")).toContain("formatCode=\"dd/mm/yyyy\"");
  });

  it("locks what was filled in without greying it, and leaves empty cells and other sheets open", () => {
    const levels = parts.get("xl/worksheets/sheet1.xml")!;
    expect(levels).toContain("<sheetProtection sheet=\"1\"");
    expect(levels).toContain("<c r=\"A6\" s=\"14\"");
    expect(parts.get("xl/styles.xml")).not.toContain("F4F4F5");
    expect(levels).toMatch(/<col min="1" max="1" [^>]*style="6"/);
    expect(parts.get("xl/worksheets/sheet2.xml")).not.toContain("sheetProtection");
  });
});

it("names columns and sheets the way Excel does", () => {
  expect([0, 25, 26, 701, 702].map(columnLetter)).toEqual(["A", "Z", "AA", "ZZ", "AAA"]);
  expect(safeSheetName("Day/Boarding: [all] sheets of the school")).toBe("Day Boarding   all  sheets of t");
});

describe("finding the table in a file", () => {
  const rows = [
    ["Levels"],
    ["About"],
    ["Code *", "Name *", "My notes"],
    ["e.g. B4", "e.g. Basic 4"],
    ["levels.code", "levels.name"],
    ["B1", "Basic 1", "x"],
    [],
    ["B2", "Basic 2"],
  ];

  it("reads our template by its hidden keys, on any sheet, with the real line numbers", () => {
    expect(templateTable([
      {
        name: "Other",
        rows: [
          ["a", "b"],
        ],
      },
      { name: "Renamed", rows },
    ], "levels")).toEqual({
      header: ["Code", "Name", "My notes"],
      keys: ["code", "name"],
      lines: [
        {
          row: TEMPLATE_FIRST_ROW,
          cells: ["B1", "Basic 1", "x"],
        },
        {
          row: 8,
          cells: ["B2", "Basic 2"],
        },
      ],
    });
    expect(templateTable([
      { name: "", rows },
    ], "classes")).toBeNull();
  });

  it("falls back to the first sheet with headings", () => {
    expect(firstTable([
      { name: "Empty", rows: [] },
      {
        name: "Mine",
        rows: [
          ["Title"],
          ["Code", "Name"],
          ["B1", "Basic 1"],
        ],
      },
    ])).toEqual({
      header: ["Code", "Name"],
      keys: null,
      lines: [
        {
          row: 3,
          cells: ["B1", "Basic 1"],
        },
      ],
    });
  });

  it("reads a form from top to bottom", () => {
    expect(templateForm([
      {
        name: "School",
        rows: [
          ["", "School"],
          ["school.name", "Name *", " Akoma "],
          ["school.code", "Code *"],
        ],
      },
    ], "school")).toEqual({
      name: { row: 2, value: "Akoma" },
      code: { row: 3, value: "" },
    });
  });
});
