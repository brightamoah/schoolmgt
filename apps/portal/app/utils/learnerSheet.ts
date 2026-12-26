import type { ClassGroup, House, LearnerExportItem, LearnerImportDefault, NewLearnerInput } from "@athena/contracts";
import { guardianRelationshipSchema, learnerSexSchema, newLearnerSchema, residencySchema } from "@athena/contracts";

const learnerColumns = [
  "first_name",
  "middle_name",
  "last_name",
  "preferred_name",
  "sex",
  "date_of_birth",
  "admission_number",
  "admission_date",
  "class",
  "residency",
  "house",
  "nationality",
  "national_id",
  "religion",
  "home_language",
  "previous_school",
  "exam_index_number",
  "medical_notes",
] as const;
const guardianColumns = [
  "relationship",
  "title",
  "first_name",
  "last_name",
  "phone",
  "alt_phone",
  "email",
  "occupation",
  "address",
] as const;

type GuardianColumn = typeof guardianColumns[number];
export type SheetColumn = typeof learnerColumns[number] | `guardian_1_${GuardianColumn}` | `guardian_2_${GuardianColumn}`;

/** Every column an import understands, in the order of the template and the export. */
export const sheetColumns: SheetColumn[] = [
  ...learnerColumns,
  ...guardianColumns.map(column => `guardian_1_${column}` as const),
  ...guardianColumns.map(column => `guardian_2_${column}` as const),
];
export const requiredSheetColumns: SheetColumn[] = ["first_name", "last_name"];

/** Other headings schools use, in English, French and Spanish. The page adds its own labels. */
const headings: Partial<Record<SheetColumn, string[]>> = {
  first_name: [
    "first names",
    "given name",
    "forename",
    "firstname",
    "prénom",
    "nombre",
  ],
  middle_name: [
    "middle name",
    "middle names",
    "other name",
    "other names",
    "othernames",
  ],
  last_name: [
    "last name",
    "surname",
    "family name",
    "lastname",
    "nom",
    "apellido",
    "apellidos",
  ],
  preferred_name: ["known as", "nickname"],
  sex: ["gender", "sexe", "sexo"],
  date_of_birth: [
    "dob",
    "d.o.b.",
    "birth date",
    "birthdate",
    "birthday",
    "date de naissance",
    "fecha de nacimiento",
  ],
  admission_number: [
    "admission no",
    "adm no",
    "admission",
    "student id",
    "student number",
    "learner id",
    "index no",
  ],
  admission_date: [
    "date of admission",
    "date admitted",
    "admitted on",
    "enrolment date",
    "enrollment date",
  ],
  class: [
    "class name",
    "form",
    "stream",
    "class code",
    "classe",
    "clase",
  ],
  residency: ["day boarding", "boarding status", "status day boarding"],
  house: ["hall", "maison", "casa"],
  nationality: ["country", "nationalité", "nacionalidad"],
  national_id: [
    "ghana card",
    "ghana card number",
    "nin",
    "id number",
  ],
  home_language: ["language", "mother tongue"],
  previous_school: ["former school", "last school"],
  exam_index_number: ["index number", "bece index number", "wassce index number"],
  medical_notes: ["medical", "allergies", "health"],
  guardian_1_relationship: ["relationship", "relation", "guardian relationship"],
  guardian_1_first_name: ["guardian first name", "parent first name"],
  guardian_1_last_name: [
    "guardian surname",
    "guardian last name",
    "parent surname",
    "parent last name",
  ],
  guardian_1_phone: [
    "phone",
    "phone number",
    "contact",
    "contact number",
    "guardian phone",
    "guardian phone number",
    "parent phone",
    "parent contact",
  ],
  guardian_1_email: ["email", "guardian email", "parent email"],
  guardian_1_occupation: ["occupation", "guardian occupation"],
  guardian_1_address: ["address", "guardian address", "home address"],
};

const words = {
  sex: {
    female: [
      "f",
      "girl",
      "woman",
      "féminin",
      "fille",
      "femenino",
      "mujer",
    ],
    male: [
      "m",
      "boy",
      "man",
      "masculin",
      "garçon",
      "masculino",
      "hombre",
    ],
  },
  residency: {
    day: [
      "d",
      "day student",
      "day scholar",
      "non boarder",
      "externe",
      "externo",
    ],
    boarding: [
      "b",
      "boarder",
      "border",
      "boarding student",
      "interne",
      "interno",
    ],
  },
  relationship: {
    mother: ["mum", "mom", "mère", "madre"],
    father: ["dad", "père", "padre"],
    grandparent: [
      "grandmother",
      "grandfather",
      "grandma",
      "grandpa",
    ],
    sibling: ["brother", "sister"],
    aunt_uncle: ["aunt", "uncle", "auntie", "aunty"],
  },
} as const;

/** Small letters, no accents, and only letters and digits: `Admission No.` → `admission no`. */
export function plainText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** What each column of the file holds; null for a heading nobody recognises. A field is used once. */
export function matchColumns(
  header: string[],
  labels: Record<SheetColumn, string>,
): (SheetColumn | null)[] {
  const known = new Map<string, SheetColumn>();
  for (const column of [...sheetColumns].reverse()) {
    for (const heading of headings[column] ?? []) known.set(plainText(heading), column);
  }
  for (const column of sheetColumns) {
    known.set(plainText(column), column);
    known.set(plainText(labels[column]), column);
  }

  const used = new Set<SheetColumn>();
  return header.map((heading) => {
    const column = known.get(plainText(heading));
    if (!column || used.has(column)) return null;
    used.add(column);
    return column;
  });
}

export type DateOrder = "day" | "month";

/** Whether `03/04/2015` is 3 April or March 4: decided by a date that can only be read one way. */
export function dateOrderOf(values: string[]): DateOrder | null {
  for (const value of values) {
    const parts = /^(\d{1,2})[/.\-](\d{1,2})[/.\-]\d{2,4}$/.exec(value.trim());
    if (!parts) continue;
    if (Number(parts[1]) > 12) return "day";
    if (Number(parts[2]) > 12) return "month";
  }
  return null;
}

function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? date.toISOString().slice(0, 10)
    : null;
}

const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

/** A date as people or Excel write it, as `YYYY-MM-DD`; null when it is not a date. */
export function readSheetDate(value: string, order: DateOrder): string | null {
  const text = value.trim();
  const fullYear = (year: string) => year.length > 2
    ? Number(year)
    : Number(year) + (Number(year) > new Date().getFullYear() % 100
      ? 1900
      : 2000);

  let parts = /^(\d{4})[/.\-](\d{1,2})[/.\-](\d{1,2})(?:[T ].*)?$/.exec(text);
  if (parts) return isoDate(Number(parts[1]), Number(parts[2]), Number(parts[3]));

  parts = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4}|\d{2})$/.exec(text);
  if (parts) {
    const [first, second] = [
      Number(parts[1]),
      Number(parts[2]),
    ];
    return order === "day"
      ? isoDate(fullYear(parts[3]!), second, first)
      : isoDate(fullYear(parts[3]!), first, second);
  }

  parts = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3,9})\.?,?[\s-]+(\d{4}|\d{2})$/i.exec(text);
  if (parts) {
    const month = MONTHS.indexOf(parts[2]!.slice(0, 3).toLowerCase()) + 1;
    return month > 0
      ? isoDate(fullYear(parts[3]!), month, Number(parts[1]))
      : null;
  }

  // Excel counts days from 1900 (its day 60 never existed, so real dates start at 30 December 1899).
  if (/^\d{4,5}(?:\.\d+)?$/.test(text)) {
    const days = Math.floor(Number(text));
    return days > 7000 && days < 60000
      ? new Date(Date.UTC(1899, 11, 30) + days * 86_400_000).toISOString().slice(0, 10)
      : null;
  }
  return null;
}

export type SheetProblem = "required" | "invalid" | "unknown" | "birth_date" | "guardian_unnamed";
export type SheetIssue = { column: SheetColumn; problem: SheetProblem };

export type SheetRow = {
  /** The line in the file, as a spreadsheet shows it. */
  row: number;
  cells: string[];
  name: string;
  /** Also known when something else in the row is wrong. */
  classId: string | null;
  learner: NewLearnerInput | null;
  /** Empty cells that got a usual value; they change nothing about a learner who is already here. */
  defaulted: LearnerImportDefault[];
  issues: SheetIssue[];
};

export type SheetContext = {
  dateOrder: DateOrder;
  /** For rows without an admission date. */
  admissionDate: string;
  phoneCountry: string | null;
  /** Classes of the year learners join. */
  classes: Pick<ClassGroup, "id" | "name" | "code">[];
  houses: Pick<House, "id" | "name" | "code">[];
  /** Country codes by their name in plain text. */
  countries: Map<string, string>;
  /** Words of the page's language for each choice, such as `Fille` for `female`. */
  choiceLabel: (kind: keyof typeof words, value: string) => string;
};

function pick<T extends string>(
  kind: keyof typeof words,
  value: string,
  options: readonly T[],
  context: SheetContext,
): T | undefined {
  const plain = plainText(value);
  const others = words[kind] as Partial<Record<string, readonly string[]>>;
  return options.find(option =>
    [
      option,
      context.choiceLabel(kind, option),
      ...(others[option] ?? []),
    ].some(word => plainText(word) === plain));
}

function byNameOrCode(items: { id: string; name: string; code: string }[], value: string): string | undefined {
  const plain = plainText(value);
  return (items.find(item => plainText(item.name) === plain) ?? items.find(item => plainText(item.code) === plain))?.id;
}

/** Where the contract's own checks point, as a column of the file; `filled` are the guardians it was given. */
function columnAt(path: PropertyKey[], filled: number[]): SheetColumn {
  if (path[0] === "guardians") {
    const field = String(path.at(-1));
    const column = `guardian_${filled[Number(path[1] ?? 0)] ?? 1}_${field}` as SheetColumn;
    return sheetColumns.includes(column)
      ? column
      : "guardian_1_phone";
  }
  const column = String(path[0]) as SheetColumn;
  return sheetColumns.includes(column)
    ? column
    : "first_name";
}

/** Turns one line of the file into a learner, or says what is wrong with it. */
export function readSheetRow(
  cells: string[],
  row: number,
  columns: (SheetColumn | null)[],
  context: SheetContext,
): SheetRow {
  const text = Object.fromEntries(columns.flatMap((column, index) => column
    ? [
        [column, cells[index]?.trim() ?? ""],
      ]
    : [])) as Partial<Record<SheetColumn, string>>;
  const issues: SheetIssue[] = [];

  /** Reads a filled-in cell; a value it cannot use is a problem, an empty cell is not. */
  function read<T>(column: SheetColumn, convert: (value: string) => T | null | undefined, problem: SheetProblem): T | null {
    const value = text[column];
    if (!value) return null;
    const result = convert(value) ?? null;
    if (result === null) issues.push({ column, problem });
    return result;
  }

  for (const column of requiredSheetColumns) {
    if (!text[column]) issues.push({ column, problem: "required" });
  }

  const readDate = (value: string) => readSheetDate(value, context.dateOrder);
  const classId = read("class", value => byNameOrCode(context.classes, value), "unknown");
  const filled: number[] = [];
  const defaulted: LearnerImportDefault[] = [];
  if (!text.admission_date) defaulted.push("admission_date");
  if (!text.residency) defaulted.push("residency");
  const guardians = ([1, 2] as const).flatMap((number) => {
    const cell = (column: GuardianColumn) => text[`guardian_${number}_${column}`] ?? "";
    if (guardianColumns.every(column => !cell(column))) return [];
    filled.push(number);
    if (!cell("relationship")) {
      defaulted.push(filled.length === 1
        ? "first_relationship"
        : "second_relationship");
    }
    // Often only a second phone number: one problem, not two missing names.
    const unnamed = !cell("first_name") && !cell("last_name");
    if (unnamed) issues.push({ column: `guardian_${number}_first_name`, problem: "guardian_unnamed" });
    for (const column of ["first_name", "last_name", "phone"] as const) {
      if (!cell(column) && !(unnamed && column !== "phone")) issues.push({ column: `guardian_${number}_${column}`, problem: "required" });
    }
    return [
      {
        guardian: {
          title: cell("title"),
          first_name: cell("first_name"),
          last_name: cell("last_name"),
          phone: cell("phone"),
          alt_phone: cell("alt_phone"),
          email: cell("email"),
          occupation: cell("occupation"),
          address: cell("address"),
          phone_country: context.phoneCountry,
        },
        relationship: read(
          `guardian_${number}_relationship`,
          value => pick("relationship", value, guardianRelationshipSchema.options, context),
          "unknown",
        ) ?? "guardian" as const,
        is_primary: number === 1,
        is_emergency_contact: true,
        is_fee_payer: number === 1,
      },
    ];
  });

  const learner: NewLearnerInput = {
    first_name: text.first_name ?? "",
    middle_name: text.middle_name,
    last_name: text.last_name ?? "",
    preferred_name: text.preferred_name,
    date_of_birth: read("date_of_birth", readDate, "invalid"),
    sex: read("sex", value => pick("sex", value, learnerSexSchema.options, context), "unknown"),
    admission_date: read("admission_date", readDate, "invalid") ?? context.admissionDate,
    admission_number: text.admission_number,
    nationality: read("nationality", value => /^[a-z]{2}$/i.test(value)
      ? value
      : context.countries.get(plainText(value)), "unknown"),
    national_id: text.national_id,
    religion: text.religion,
    home_language: text.home_language,
    residency: read("residency", value => pick("residency", value, residencySchema.options, context), "unknown") ?? "day",
    house_id: read("house", value => byNameOrCode(context.houses, value), "unknown"),
    previous_school: text.previous_school,
    exam_index_number: text.exam_index_number,
    medical_notes: text.medical_notes,
    guardians,
    enrolment: classId
      ? { class_group_id: classId }
      : null,
  };

  // The contract only compares the dates once everything else is right; say it at once.
  if (learner.date_of_birth && learner.date_of_birth >= learner.admission_date) {
    issues.push({ column: "date_of_birth", problem: "birth_date" });
  }

  const checked = newLearnerSchema.safeParse(learner);
  if (!checked.success) {
    for (const issue of checked.error.issues) {
      const column = columnAt(issue.path, filled);
      if (issues.some(item => item.column === column
        || (item.problem === "guardian_unnamed" && item.column === column.replace("last_name", "first_name")))) {
        continue;
      }
      issues.push({
        column,
        problem: column === "date_of_birth"
          ? "birth_date"
          : "invalid",
      });
    }
  }

  return {
    row,
    cells,
    name: [text.first_name, text.middle_name, text.last_name].filter(Boolean).join(" "),
    classId,
    learner: issues.length === 0
      ? learner
      : null,
    defaulted,
    issues,
  };
}

/** An exported learner in the import's columns, so a school can edit the file and read it back. */
export function exportCells(
  learner: LearnerExportItem,
  choiceLabel: SheetContext["choiceLabel"],
): Partial<Record<SheetColumn, string>> {
  return {
    first_name: learner.first_name,
    middle_name: learner.middle_name ?? "",
    last_name: learner.last_name,
    preferred_name: learner.preferred_name ?? "",
    sex: learner.sex
      ? choiceLabel("sex", learner.sex)
      : "",
    date_of_birth: learner.date_of_birth ?? "",
    admission_number: learner.admission_number,
    admission_date: learner.admission_date,
    class: learner.class_name ?? "",
    residency: choiceLabel("residency", learner.residency),
    house: learner.house_name ?? "",
    nationality: learner.nationality ?? "",
    national_id: learner.national_id ?? "",
    religion: learner.religion ?? "",
    home_language: learner.home_language ?? "",
    previous_school: learner.previous_school ?? "",
    exam_index_number: learner.exam_index_number ?? "",
    ...Object.fromEntries(learner.guardians.slice(0, 2).flatMap((guardian, index) =>
      guardianColumns.map(column => [
        `guardian_${index + 1}_${column}`,
        column === "relationship"
          ? choiceLabel("relationship", guardian.relationship)
          : guardian[column] ?? "",
      ]))),
  };
}

/** A row's cells by column, as they were typed; dates in the one way a new file can hold them. */
export function typedCells(
  row: SheetRow,
  columns: (SheetColumn | null)[],
  dateOrder: DateOrder,
): Partial<Record<SheetColumn, string>> {
  return Object.fromEntries(columns.flatMap((column, index) => {
    if (!column) return [];
    const value = row.cells[index]?.trim() ?? "";
    return [
      [
        column,
        column === "date_of_birth" || column === "admission_date"
          ? readSheetDate(value, dateOrder) ?? value
          : value,
      ],
    ];
  }));
}
