import type { SheetColumn, SheetContext } from "../app/utils/learnerSheet";
import { importLearnersRequestSchema } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { toCsv } from "../app/utils/csv";
import { dateOrderOf, exportCells, matchColumns, readSheetDate, readSheetRow, sheetColumns } from "../app/utils/learnerSheet";
import { decodeText, parseCells } from "../app/utils/workbook";
import { moveDecisions, suggestMove } from "../app/utils/yearMove";

const id = (n: number) => `01900000-0000-7000-8000-00000000000${n}`;
const labels = Object.fromEntries(sheetColumns.map(column => [column, `Label ${column}`])) as Record<SheetColumn, string>;
const context: SheetContext = {
  dateOrder: "day",
  admissionDate: "2026-09-01",
  phoneCountry: "GH",
  classes: [
    {
      id: id(1),
      name: "Basic 4 Gold",
      code: "B4-G",
    },
  ],
  houses: [
    {
      id: id(2),
      name: "Aggrey House",
      code: "AGG",
    },
  ],
  countries: new Map([
    ["ghana", "GH"],
  ]),
  choiceLabel: (_, value) => ({ female: "Fille" })[value] ?? value,
};
function read(header: string[], cells: string[]) {
  return readSheetRow(cells, 2, matchColumns(header, labels), context);
}

describe("reading cells", () => {
  it("reads quotes, line breaks and separators", () => {
    expect(parseCells("\uFEFFa,b\r\n\"x, \"\"y\"\"\nz\",2\r\n")).toEqual([
      ["a", "b"],
      ["x, \"y\"\nz", "2"],
    ]);
    expect(parseCells("a;b\n1,5;2")).toEqual([
      ["a", "b"],
      ["1,5", "2"],
    ]);
    expect(parseCells("a\tb\n\t2")).toEqual([
      ["a", "b"],
      ["", "2"],
    ]);
  });

  it("reads back what an export defused", () => {
    expect(parseCells(toCsv([
      ["+233241234567", "=1"],
      ["O'Neil", "-"],
    ]))).toEqual([
      ["+233241234567", "=1"],
      ["O'Neil", "-"],
    ]);
  });

  it("reads files Excel saved in an older encoding", () => {
    expect(decodeText(new Uint8Array([0x52, 0x65, 0x6E, 0xE9]))).toBe("René");
    expect(decodeText(new TextEncoder().encode("René"))).toBe("René");
  });
});

describe("dates", () => {
  it.each([
    ["2015-04-03", "2015-04-03"],
    ["3/4/2015", "2015-04-03"],
    ["03.04.15", "2015-04-03"],
    ["3-Apr-2015", "2015-04-03"],
    ["3rd April 2015", "2015-04-03"],
    ["42097", "2015-04-03"],
    ["31/02/2015", null],
    ["soon", null],
    ["12", null],
  ])("%s", (text, date) => expect(readSheetDate(text, "day")).toBe(date));

  it("reads month-first files", () => {
    expect(readSheetDate("04/03/2015", "month")).toBe("2015-04-03");
    expect(dateOrderOf(["01/02/2015", "03/25/2015"])).toBe("month");
    expect(dateOrderOf(["01/02/2015", "25/03/2015"])).toBe("day");
    expect(dateOrderOf(["01/02/2015"])).toBeNull();
  });
});

describe("matching columns", () => {
  it("knows other headings, labels and accents, and uses each field once", () => {
    expect(matchColumns([
      "Surname",
      "PRÉNOM",
      "D.O.B.",
      "Label class",
      "Parent Phone",
      "Phone",
      "Shoe size",
    ], labels))
      .toEqual([
        "last_name",
        "first_name",
        "date_of_birth",
        "class",
        "guardian_1_phone",
        null,
        null,
      ]);
  });
});

describe("reading a learner", () => {
  const header = [
    "First name",
    "Surname",
    "Gender",
    "DOB",
    "Class",
    "House",
    "Nationality",
    "Guardian first name",
    "Guardian surname",
    "Phone",
    "Relationship",
  ];

  it("understands the words schools use", () => {
    const row = read(header, [
      "Ama",
      "Mensah",
      "fille",
      "14/03/2016",
      "b4-g",
      "aggrey house",
      "Ghana",
      "Efua",
      "Mensah",
      "241234567",
      "Mum",
    ]);
    expect(row.issues).toEqual([]);
    expect(row.learner).toMatchObject({
      sex: "female",
      date_of_birth: "2016-03-14",
      admission_date: "2026-09-01",
      house_id: id(2),
      nationality: "GH",
      enrolment: {
        class_group_id: id(1),
      },
      guardians: [
        { relationship: "mother", is_primary: true },
      ],
    });
    const saved = importLearnersRequestSchema.parse({
      institution_id: id(3),
      rows: [
        { row: 2, learner: row.learner },
      ],
    });
    expect(saved.rows[0]!.learner.guardians[0]!.guardian!.phone).toBe("+233241234567");
  });

  it("says which cell is wrong", () => {
    const row = read(header, [
      "",
      "Mensah",
      "x",
      "2030-01-01",
      "Basic 9",
      "",
      "",
      "Efua",
      "Mensah",
      "123",
      "",
    ]);
    expect(row.learner).toBeNull();
    expect(Object.fromEntries(row.issues.map(issue => [issue.column, issue.problem]))).toEqual({
      first_name: "required",
      sex: "unknown",
      class: "unknown",
      date_of_birth: "birth_date",
      guardian_1_phone: "invalid",
    });
  });

  it("names a guardian without a name once, and still knows the class", () => {
    const row = read([
      "First name",
      "Surname",
      "Class",
      "Guardian 2 phone",
    ], ["Ama", "Mensah", "b4-g", "0500000001"]);
    expect(row.issues).toEqual([
      { column: "guardian_2_first_name", problem: "guardian_unnamed" },
    ]);
    expect(row.learner).toBeNull();
    expect(row.classId).toBe(id(1));
  });

  it("tells which cells got a usual value", () => {
    const header = [
      "Label first_name",
      "Label last_name",
      "Label residency",
      "Label guardian_1_first_name",
      "Label guardian_1_last_name",
      "Label guardian_1_phone",
    ];
    expect(read(header, [
      "Ama",
      "Mensah",
      "",
      "Efua",
      "Mensah",
      "0241234567",
    ]).defaulted).toEqual(["admission_date", "residency", "first_relationship"]);
    expect(read(header, ["Ama", "Mensah", "day", "", "", ""]).defaulted).toEqual(["admission_date"]);
  });
  it("reads back an exported learner", () => {
    const cells = exportCells({
      admission_number: "AKM/2020/0001",
      first_name: "Kofi",
      middle_name: null,
      last_name: "Owusu",
      preferred_name: null,
      date_of_birth: "2014-01-02",
      sex: "male",
      status: "active",
      admission_date: "2020-09-01",
      class_name: "Basic 4 Gold",
      residency: "boarding",
      house_name: "Aggrey House",
      nationality: "GH",
      national_id: null,
      religion: null,
      home_language: null,
      previous_school: null,
      exam_index_number: null,
      guardians: [
        {
          relationship: "aunt_uncle",
          title: "Mrs",
          first_name: "Adwoa",
          last_name: "Owusu",
          phone: "+233201112223",
          alt_phone: null,
          email: null,
          occupation: null,
          address: null,
        },
      ],
    }, (_, value) => value);
    const table = parseCells(toCsv([
      sheetColumns.map(column => labels[column]),
      sheetColumns.map(column => cells[column] ?? ""),
    ]));
    const row = read(table[0]!, table[1]!);
    expect(row.issues).toEqual([]);
    expect(row.learner).toMatchObject({
      admission_number: "AKM/2020/0001",
      residency: "boarding",
      guardians: [
        { relationship: "aunt_uncle" },
      ],
    });
  });
});

describe("moving to the next year", () => {
  const levels = [
    { id: "l1", name: "Basic 1" },
    { id: "l2", name: "Basic 2" },
  ];
  const item = (code: string, name: string, level: string | null) => ({
    id: code,
    code,
    name,
    level_id: level,
  });

  it("suggests the same stream of the next level, and leaving after the last", () => {
    const targets = [
      item("a", "Basic 2 Blue", "l2"),
      item("b", "Basic 2 Gold", "l2"),
    ];
    expect(suggestMove(item("x", "Basic 1 Gold", "l1"), levels, targets)).toBe("promoted:b");
    expect(suggestMove(item("x", "Basic 1 Red", "l1"), levels, targets)).toBeUndefined();
    expect(suggestMove(item("x", "Basic 1 Red", "l1"), levels, targets.slice(0, 1))).toBe("promoted:a");
    expect(suggestMove(item("x", "Basic 2 Gold", "l2"), levels, targets)).toBe("graduated");
    expect(suggestMove(item("x", "Choir", null), levels, targets)).toBeUndefined();
  });

  it("follows the class unless someone is decided differently", () => {
    expect(moveDecisions(["1", "2", "3", "4"], "promoted:b", { 2: "repeated:c", 3: "later", 4: "graduated" })).toEqual([
      { learner_id: "1", outcome: "promoted", class_group_id: "b" },
      { learner_id: "2", outcome: "repeated", class_group_id: "c" },
      { learner_id: "4", outcome: "graduated", class_group_id: null },
    ]);
    expect(moveDecisions(["1"], undefined, {})).toEqual([]);
  });
});
