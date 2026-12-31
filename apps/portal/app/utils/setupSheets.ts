import type {
  AcademicYear,
  Campus,
  ClassGroup,
  Course,
  EducationLevel,
  House,
  Institution,
  PeriodKind,
  Permission,
  Programme,
} from "@athena/contracts";
import type { ZodType } from "zod";
import type { DateOrder } from "./learnerSheet";
import {
  academicPeriodInputSchema,
  academicYearInputSchema,
  appLocaleSchema,
  assignableRoleSchema,
  boardingTypeSchema,
  calendarStructureSchema,
  campusInputSchema,
  campusStatusSchema,
  catalogStatusSchema,
  classGroupInputSchema,
  classStatusSchema,
  courseInputSchema,
  createInvitationRequestSchema,
  datesOverlap,
  datesWithin,
  educationLevelInputSchema,
  educationStageSchema,
  educationSystemSchema,
  genderPolicySchema,
  groupTermSchema,
  houseInputSchema,
  institutionInputSchema,
  institutionTypeSchema,
  isStaffRole,
  levelTermSchema,
  ownershipTypeSchema,
  periodKindSchema,
  programmeInputSchema,
  subjectTermSchema,
} from "@athena/contracts";
import { plainText, readSheetDate } from "./learnerSheet";
import { countryCodes, currencyCodes, timeZoneNames } from "./places";

/**
 * The lists of a school as spreadsheet sheets: what each column is, how a cell is read, and how a row
 * differs from what is stored. Reads and compares only; `useSetupImport` saves.
 */

/** In the order they are filled in and saved: each sheet only refers to earlier ones. */
export const setupKeys = [
  "school",
  "campuses",
  "years",
  "terms",
  "levels",
  "programmes",
  "subjects",
  "houses",
  "classes",
  "staff",
] as const;
export type SetupKey = typeof setupKeys[number];

export type CellKind = "text" | "code" | "number" | "date" | "choice" | "yesno" | "reference" | "schools";

export interface SetupColumn {
  /** The contract's name for it. */
  key: string;
  kind: CellKind;
  /** Keys of `en.json`. */
  label: string;
  hint?: string;
  help?: string;
  required?: boolean;
  /** For `choice`: the values, and where their words are. */
  options?: readonly string[];
  words?: (value: string) => string;
  /** Words a file may also have, such as the stage names of another education system. */
  otherWords?: (value: string) => string[];
  /** From A to Z in the file, for long lists. */
  sorted?: boolean;
  /** For `text`: what the file's dropdown offers. Reading still accepts other spellings of the same. */
  list?: readonly string[];
  /** For `reference`: an entry of that sheet, by name or code. */
  sheet?: SetupKey;
  min?: number;
  max?: number;
  maxlength?: number;
  width?: number;
}

export interface SetupSheet {
  key: SetupKey;
  /** Keys of `en.json`. */
  name: string;
  about: string;
  icon: string;
  permission: Permission;
  /** Where the list lives, to go back to. */
  path: string;
  columns: SetupColumn[];
  schema: ZodType<Record<string, unknown>>;
  /** Rows the template prepares. */
  capacity: number;
}

const code: SetupColumn = {
  key: "code",
  kind: "code",
  label: "academics.levels.form.code",
  help: "setup.help.code",
  required: true,
  maxlength: 24,
  width: 16,
};
const inUse: SetupColumn = { key: "is_active", kind: "yesno", label: "academics.levels.form.active" };
const catalogStatus: SetupColumn = {
  key: "status",
  kind: "choice",
  label: "academics.subjects.form.status",
  options: catalogStatusSchema.options,
  words: value => `academics.catalogStatus.${value}`,
};
const S = "settings.schools.form";

const address: SetupColumn[] = [
  {
    key: "address_line1",
    kind: "text",
    label: `${S}.addressLine1`,
    hint: "placeholders.address",
    maxlength: 160,
    width: 34,
  },
  {
    key: "address_line2",
    kind: "text",
    label: `${S}.addressLine2`,
    hint: "placeholders.addressLine2",
    maxlength: 160,
  },
  {
    key: "city",
    kind: "text",
    label: `${S}.city`,
    hint: "placeholders.city",
    maxlength: 80,
  },
  {
    key: "district",
    kind: "text",
    label: `${S}.district`,
    hint: "placeholders.district",
    maxlength: 80,
  },
  {
    key: "region",
    kind: "text",
    label: `${S}.region`,
    hint: "placeholders.region",
    maxlength: 80,
  },
  {
    key: "postal_code",
    kind: "text",
    label: `${S}.postalCode`,
    hint: "placeholders.postalCode",
    maxlength: 20,
  },
  {
    key: "country_code",
    kind: "choice",
    label: `${S}.country`,
    options: countryCodes,
    words: value => `countries.${value}`,
    sorted: true,
    width: 24,
  },
];

export const setupSheets: Record<SetupKey, SetupSheet> = {
  school: {
    key: "school",
    name: "setup.sheets.school.name",
    about: "setup.sheets.school.about",
    icon: "i-lucide-school",
    permission: "settings.manage",
    path: "/settings/schools",
    schema: institutionInputSchema as ZodType<Record<string, unknown>>,
    capacity: 1,
    columns: [
      {
        key: "name",
        kind: "text",
        label: `${S}.name`,
        hint: "placeholders.schoolName",
        required: true,
        maxlength: 160,
      },
      {
        key: "code",
        kind: "code",
        label: `${S}.code`,
        hint: `${S}.codeHint`,
        required: true,
        maxlength: 24,
      },
      {
        key: "type",
        kind: "choice",
        label: `${S}.type`,
        required: true,
        options: institutionTypeSchema.options,
        words: value => `settings.schools.types.${value}`,
      },
      {
        key: "education_system",
        kind: "choice",
        label: `${S}.system`,
        required: true,
        options: educationSystemSchema.options,
        words: value => `settings.schools.systems.${value}.label`,
      },
      {
        key: "calendar_structure",
        kind: "choice",
        label: `${S}.calendar`,
        hint: `${S}.calendarHint`,
        required: true,
        options: calendarStructureSchema.options,
        words: value => `settings.schools.calendars.${value}`,
      },
      {
        key: "currency",
        kind: "choice",
        label: `${S}.currency`,
        required: true,
        options: currencyCodes,
        words: value => `currencies.${value}`,
      },
      {
        key: "timezone",
        kind: "text",
        label: `${S}.timezone`,
        hint: "setup.help.timezone",
        list: timeZoneNames,
        required: true,
        maxlength: 64,
      },
      {
        key: "locale",
        kind: "choice",
        label: `${S}.locale`,
        required: true,
        options: appLocaleSchema.options,
        words: value => `setup.languages.${value}`,
      },
      {
        key: "level_term",
        kind: "choice",
        label: `${S}.levelTerm`,
        options: levelTermSchema.options,
        words: value => `academics.vocab.level.${value}.one`,
      },
      {
        key: "group_term",
        kind: "choice",
        label: `${S}.groupTerm`,
        options: groupTermSchema.options,
        words: value => `academics.vocab.group.${value}.one`,
      },
      {
        key: "subject_term",
        kind: "choice",
        label: `${S}.subjectTerm`,
        options: subjectTermSchema.options,
        words: value => `academics.vocab.subject.${value}.one`,
      },
      {
        key: "ownership",
        kind: "choice",
        label: `${S}.ownership`,
        options: ownershipTypeSchema.options,
        words: value => `settings.schools.ownerships.${value}`,
      },
      {
        key: "gender_policy",
        kind: "choice",
        label: `${S}.genderPolicy`,
        options: genderPolicySchema.options,
        words: value => `settings.schools.genderPolicies.${value}`,
      },
      {
        key: "boarding",
        kind: "choice",
        label: `${S}.boarding`,
        options: boardingTypeSchema.options,
        words: value => `settings.schools.boardingTypes.${value}`,
      },
      {
        key: "registration_number",
        kind: "text",
        label: `${S}.registration`,
        hint: "placeholders.registration",
        maxlength: 60,
      },
      {
        key: "email",
        kind: "text",
        label: `${S}.email`,
        hint: "placeholders.replyTo",
        maxlength: 254,
      },
      {
        key: "phone",
        kind: "text",
        label: `${S}.phone`,
        hint: "placeholders.officePhone",
        maxlength: 40,
      },
      {
        key: "website",
        kind: "text",
        label: `${S}.website`,
        hint: "setup.help.website",
        maxlength: 255,
      },
      ...address,
    ],
  },
  campuses: {
    key: "campuses",
    name: "setup.sheets.campuses.name",
    about: "setup.sheets.campuses.about",
    icon: "i-lucide-map-pin",
    permission: "settings.manage",
    path: "/settings/schools",
    schema: campusInputSchema as ZodType<Record<string, unknown>>,
    capacity: 40,
    columns: [
      { ...code, hint: "placeholders.campusCode" },
      {
        key: "name",
        kind: "text",
        label: `${S}.name`,
        hint: "placeholders.campusName",
        required: true,
        maxlength: 160,
        width: 28,
      },
      {
        key: "is_main",
        kind: "yesno",
        label: `${S}.isMain`,
        help: `${S}.isMainHint`,
      },
      {
        key: "phone",
        kind: "text",
        label: `${S}.phone`,
        hint: "placeholders.officePhone",
        maxlength: 40,
        width: 20,
      },
      ...address,
      {
        key: "status",
        kind: "choice",
        label: `${S}.status`,
        options: campusStatusSchema.options,
        words: value => `settings.schools.campusStatuses.${value}`,
      },
    ],
  },
  years: {
    key: "years",
    name: "setup.sheets.years.name",
    about: "setup.sheets.years.about",
    icon: "i-lucide-calendar-range",
    permission: "academics.manage",
    path: "/academics",
    schema: academicYearInputSchema as ZodType<Record<string, unknown>>,
    capacity: 20,
    columns: [
      {
        key: "name",
        kind: "text",
        label: "academics.years.form.name",
        hint: "placeholders.year",
        required: true,
        maxlength: 40,
        width: 20,
      },
      {
        key: "starts_on",
        kind: "date",
        label: "academics.years.form.startsOn",
        hint: "spreadsheet.dateHint",
        required: true,
      },
      {
        key: "ends_on",
        kind: "date",
        label: "academics.years.form.endsOn",
        hint: "spreadsheet.dateHint",
        required: true,
      },
      {
        key: "is_current",
        kind: "yesno",
        label: "setup.columns.current",
        help: "setup.help.current",
      },
    ],
  },
  terms: {
    key: "terms",
    name: "setup.sheets.terms.name",
    about: "setup.sheets.terms.about",
    icon: "i-lucide-calendar-days",
    permission: "academics.manage",
    path: "/academics",
    schema: academicPeriodInputSchema as ZodType<Record<string, unknown>>,
    capacity: 60,
    columns: [
      {
        key: "academic_year_id",
        kind: "reference",
        sheet: "years",
        label: "academics.classes.form.year",
        required: true,
        width: 20,
      },
      {
        key: "name",
        kind: "text",
        label: "academics.periods.form.name",
        hint: "placeholders.term",
        required: true,
        maxlength: 40,
        width: 20,
      },
      {
        key: "kind",
        kind: "choice",
        label: "academics.periods.form.kind",
        options: periodKindSchema.options,
        words: value => `academics.periodKinds.${value}`,
      },
      {
        key: "starts_on",
        kind: "date",
        label: "academics.periods.form.startsOn",
        hint: "spreadsheet.dateHint",
        required: true,
      },
      {
        key: "ends_on",
        kind: "date",
        label: "academics.periods.form.endsOn",
        hint: "spreadsheet.dateHint",
        required: true,
      },
    ],
  },
  levels: {
    key: "levels",
    name: "setup.sheets.levels.name",
    about: "setup.sheets.levels.about",
    icon: "i-lucide-layers",
    permission: "academics.manage",
    path: "/academics/levels",
    schema: educationLevelInputSchema as ZodType<Record<string, unknown>>,
    capacity: 100,
    columns: [
      { ...code, hint: "placeholders.levelCode" },
      {
        key: "name",
        kind: "text",
        label: "academics.levels.form.name",
        hint: "placeholders.levelName",
        required: true,
        maxlength: 80,
        width: 22,
      },
      {
        key: "stage",
        kind: "choice",
        label: "academics.levels.form.stage",
        options: educationStageSchema.options,
        words: value => `settings.schools.stageNames.generic.${value}`,
        // The template of a new school is made before anyone has chosen its system.
        otherWords: value => educationSystemSchema.options.map(system => `settings.schools.stageNames.${system}.${value}`),
        width: 24,
      },
      {
        key: "age_from",
        kind: "number",
        label: "academics.levels.form.ageFrom",
        hint: "placeholders.ageFrom",
        min: 0,
        max: 99,
      },
      {
        key: "age_to",
        kind: "number",
        label: "academics.levels.form.ageTo",
        hint: "placeholders.ageTo",
        min: 0,
        max: 99,
      },
      {
        key: "external_exam",
        kind: "text",
        label: "academics.levels.form.exam",
        hint: "placeholders.externalExam",
        maxlength: 60,
      },
      inUse,
    ],
  },
  programmes: {
    key: "programmes",
    name: "setup.sheets.programmes.name",
    about: "setup.sheets.programmes.about",
    icon: "i-lucide-route",
    permission: "academics.manage",
    path: "/academics/programmes",
    schema: programmeInputSchema as ZodType<Record<string, unknown>>,
    capacity: 100,
    columns: [
      { ...code, hint: "placeholders.programmeCode" },
      {
        key: "name",
        kind: "text",
        label: "academics.programmes.form.name",
        hint: "placeholders.programme",
        required: true,
        maxlength: 160,
        width: 28,
      },
      {
        key: "award",
        kind: "text",
        label: "academics.programmes.form.award",
        hint: "academics.programmes.form.awardHint",
        maxlength: 80,
      },
      {
        key: "duration_periods",
        kind: "number",
        label: "academics.programmes.form.duration",
        hint: "placeholders.duration",
        min: 1,
        max: 60,
      },
      {
        key: "credits_required",
        kind: "number",
        label: "academics.programmes.form.credits",
        hint: "placeholders.creditsRequired",
        min: 0,
        max: 9999,
      },
      {
        key: "description",
        kind: "text",
        label: "academics.programmes.form.description",
        hint: "placeholders.programmeAbout",
        maxlength: 1000,
        width: 40,
      },
      catalogStatus,
    ],
  },
  subjects: {
    key: "subjects",
    name: "setup.sheets.subjects.name",
    about: "setup.sheets.subjects.about",
    icon: "i-lucide-book-open",
    permission: "academics.manage",
    path: "/academics/subjects",
    schema: courseInputSchema as ZodType<Record<string, unknown>>,
    capacity: 500,
    columns: [
      { ...code, hint: "academics.subjects.form.codeHint" },
      {
        key: "name",
        kind: "text",
        label: "academics.subjects.form.name",
        hint: "placeholders.subject",
        required: true,
        maxlength: 160,
        width: 28,
      },
      {
        key: "department",
        kind: "text",
        label: "academics.subjects.form.department",
        hint: "placeholders.department",
        maxlength: 80,
        width: 20,
      },
      {
        key: "credits",
        kind: "number",
        label: "academics.subjects.form.credits",
        hint: "placeholders.credits",
        min: 0,
        max: 999,
      },
      {
        key: "description",
        kind: "text",
        label: "academics.subjects.form.description",
        hint: "placeholders.subjectAbout",
        maxlength: 1000,
        width: 40,
      },
      catalogStatus,
    ],
  },
  houses: {
    key: "houses",
    name: "setup.sheets.houses.name",
    about: "setup.sheets.houses.about",
    icon: "i-lucide-house",
    permission: "learners.manage",
    path: "/academics/houses",
    schema: houseInputSchema as ZodType<Record<string, unknown>>,
    capacity: 60,
    columns: [
      { ...code, hint: "placeholders.houseCode" },
      {
        key: "name",
        kind: "text",
        label: "learners.houses.form.name",
        hint: "learners.houses.form.nameHint",
        required: true,
        maxlength: 80,
        width: 26,
      },
      inUse,
    ],
  },
  classes: {
    key: "classes",
    name: "setup.sheets.classes.name",
    about: "setup.sheets.classes.about",
    icon: "i-lucide-users-round",
    permission: "academics.manage",
    path: "/academics/classes",
    schema: classGroupInputSchema as ZodType<Record<string, unknown>>,
    capacity: 300,
    columns: [
      { ...code, hint: "academics.classes.form.codeHint" },
      {
        key: "name",
        kind: "text",
        label: "academics.classes.form.name",
        hint: "placeholders.className",
        required: true,
        maxlength: 80,
        width: 22,
      },
      {
        key: "academic_year_id",
        kind: "reference",
        sheet: "years",
        label: "academics.classes.form.year",
        required: true,
        width: 20,
      },
      {
        key: "level_id",
        kind: "reference",
        sheet: "levels",
        label: "academics.classes.form.level",
        width: 22,
      },
      {
        key: "programme_id",
        kind: "reference",
        sheet: "programmes",
        label: "academics.classes.form.programme",
        width: 24,
      },
      {
        key: "campus_id",
        kind: "reference",
        sheet: "campuses",
        label: "academics.classes.form.campus",
        width: 22,
      },
      {
        key: "capacity",
        kind: "number",
        label: "academics.classes.form.capacity",
        hint: "placeholders.capacity",
        min: 1,
        max: 2000,
      },
      {
        key: "room",
        kind: "text",
        label: "academics.classes.form.room",
        hint: "placeholders.room",
        maxlength: 40,
      },
      {
        key: "status",
        kind: "choice",
        label: "academics.classes.form.status",
        options: classStatusSchema.options,
        words: value => `academics.classes.statuses.${value}`,
      },
    ],
  },
  staff: {
    key: "staff",
    name: "setup.sheets.staff.name",
    about: "setup.sheets.staff.about",
    icon: "i-lucide-contact-round",
    permission: "people.manage",
    path: "/people/invitations",
    schema: createInvitationRequestSchema as ZodType<Record<string, unknown>>,
    capacity: 300,
    columns: [
      {
        key: "name",
        kind: "text",
        label: "people.invitations.form.name",
        hint: "placeholders.fullName",
        required: true,
        maxlength: 120,
        width: 26,
      },
      {
        key: "email",
        kind: "text",
        label: "people.invitations.form.email",
        hint: "placeholders.staffEmail",
        required: true,
        maxlength: 254,
        width: 32,
      },
      {
        key: "role",
        kind: "choice",
        label: "people.invitations.form.role",
        required: true,
        options: assignableRoleSchema.options.filter(isStaffRole),
        words: value => `roles.${value}`,
        width: 26,
      },
      {
        key: "institution_ids",
        kind: "schools",
        label: "people.schools.label",
        hint: "setup.hints.schools",
        help: "setup.help.schools",
        width: 32,
      },
    ],
  },
};

/** The sheets of a file for one list: a year is of little use without its terms. */
export function listSheets(key: SetupKey): SetupKey[] {
  return key === "years"
    ? ["years", "terms"]
    : [key];
}

/** What the school has now. Lists the person may not see are empty. */
export interface SchoolRecords {
  institution: Institution | null;
  years: AcademicYear[];
  levels: EducationLevel[];
  programmes: Programme[];
  courses: Course[];
  houses: House[];
  classes: ClassGroup[];
  /** Members and open invitations. */
  staff: { email: string; name: string; role: string; institution_ids: string[] }[];
}

type StoredEntry = { id: string; closed: boolean } & Record<string, unknown>;

/** Stored entries in the shape of their sheet. */
export function storedEntries(records: SchoolRecords): Record<SetupKey, StoredEntry[]> {
  const closed = new Set(records.years.filter(year => year.status === "closed").map(year => year.id));
  const open = <T extends { id: string }>(items: T[]): StoredEntry[] => items.map(item => ({ ...item, closed: false }));
  return {
    school: records.institution
      ? open([records.institution])
      : [],
    campuses: open<Campus>(records.institution?.campuses ?? []),
    years: records.years.map(year => ({
      ...year,
      is_current: year.status === "active",
      closed: closed.has(year.id),
    })),
    terms: records.years.flatMap(year => year.periods.map(period => ({
      ...period,
      closed: closed.has(year.id) || period.status === "closed",
    }))),
    levels: open(records.levels),
    programmes: open(records.programmes),
    subjects: open(records.courses),
    houses: open(records.houses),
    classes: records.classes.map(item => ({
      ...item,
      closed: closed.has(item.academic_year_id),
    })),
    staff: records.staff.map(person => ({ ...person, id: person.email, closed: false })),
  };
}

export type Words = (key: string) => string;

/** Stored entries as cells of the template. Closed years can no longer change, so they stay out. */
export function setupCells(key: SetupKey, records: SchoolRecords, words: Words): Record<string, string>[] {
  const all = storedEntries(records);
  return all[key].filter(entry => !entry.closed).map(entry => Object.fromEntries(setupSheets[key].columns.map((column) => {
    const value = entry[column.key];
    // A file does not change the schools of somebody who is here already.
    if (value === null || value === undefined || column.kind === "schools") return [column.key, ""];
    if (column.kind === "choice") {
      return [
        column.key,
        words(column.words!(String(value))),
      ];
    }
    if (column.kind === "yesno") {
      return [
        column.key,
        words(value
          ? "common.yes"
          : "common.no"),
      ];
    }
    if (column.kind === "reference") {
      return [
        column.key,
        String(all[column.sheet!].find(item => item.id === value)?.name ?? ""),
      ];
    }
    return [
      column.key,
      String(value),
    ];
  })));
}

export type SetupProblem
  = | "required"
    | "invalid"
    | "code"
    | "unknown"
    | "repeated"
    | "order"
    | "outside_year"
    | "overlap"
    | "closed"
    | "current"
    | "main_campus"
    | "depends"
    | "year_change";
export interface SetupIssue {
  /** Null when it is about the whole row. */
  column: string | null;
  problem: SetupProblem;
}

export type SetupState = "new" | "changed" | "same" | "blocked";

export interface SetupEntry {
  sheet: SetupKey;
  row: number;
  /** What people call it. */
  name: string;
  /** Finds the same entry in the file, in the school and after it was saved. */
  identity: string;
  id: string | null;
  state: SetupState;
  issues: SetupIssue[];
  /** Columns that differ from what is stored. */
  changes: string[];
  /** Ready to send, except for `references`. */
  body: Record<string, unknown>;
  /** The identity of each entry it refers to, by column. */
  references: Record<string, string>;
  /** The staff member is here already, with another role or only in other schools. A file changes neither. */
  note: "other_role" | "other_school" | null;
  cells: Record<string, string>;
}

export interface SetupInput {
  key: SetupKey;
  rows: { row: number; cells: Record<string, string> }[];
}

const YES = [
  "yes",
  "y",
  "true",
  "1",
  "oui",
  "si",
  "vrai",
  "verdadero",
];
const NO = [
  "no",
  "n",
  "false",
  "0",
  "non",
  "faux",
  "falso",
];
/** Stands for an entry that is only created when the file is saved. */
export const LATER = "01900000-0000-7000-8000-000000000000";

function identityOf(key: SetupKey, entry: object, yearIdentity = ""): string {
  const value = entry as { code?: unknown; name?: unknown; email?: unknown };
  const text = (part: unknown) => String(part ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (key === "school") return "school";
  if (key === "years") return text(value.name);
  if (key === "terms") return `${yearIdentity}|${text(value.name)}`;
  if (key === "classes") return `${yearIdentity}|${text(value.code)}`;
  if (key === "staff") return text(value.email);
  return text(value.code);
}

/** The ids of everything the school has, by sheet and identity. */
export function storedIdentities(records: SchoolRecords): Map<string, string> {
  const all = storedEntries(records);
  const years = new Map(records.years.map(year => [
    year.id,
    identityOf("years", year),
  ]));
  return new Map(setupKeys.flatMap(key => all[key].map((entry): [string, string] => [
    `${key}|${identityOf(key, entry, years.get(String(entry.academic_year_id)))}`,
    entry.id,
  ])));
}

export interface SetupContext {
  words: Words;
  dateOrder: DateOrder;
  /** Terms get this kind when the file does not say. */
  periodKind: PeriodKind;
  /** The schools this person may give to somebody. */
  schools: { id: string; name: string; code: string }[];
}

/**
 * The schools in one cell, separated by commas; the file's own school is `LATER`, because it may not exist yet.
 * Undefined when one of them is not known.
 */
function readSchools(value: string, own: string[], context: SetupContext): string[] | undefined {
  const ownWords = [
    context.words("setup.thisSchool"),
    ...own,
  ].map(plainText).filter(Boolean);
  const find = (text: string): string[] | undefined => {
    const plain = plainText(text);
    if (ownWords.includes(plain)) return [LATER];
    if (plain === plainText(context.words("schoolMenu.all"))) {
      return [
        LATER,
        ...context.schools.map(school => school.id),
      ];
    }
    const school = context.schools.find(item => plainText(item.name) === plain)
      ?? context.schools.find(item => plainText(item.code) === plain);
    return school && [school.id];
  };
  // The name of a school may have a comma itself.
  const whole = find(value);
  if (whole) return whole;
  const found = value.split(/[,;\n]/).filter(part => part.trim()).map(find);
  return found.length > 0 && found.every(ids => ids !== undefined)
    ? [
        ...new Set(found.flat()),
      ]
    : undefined;
}

function readCell(column: SetupColumn, value: string, context: SetupContext): unknown {
  switch (column.kind) {
    case "date":
      return readSheetDate(value, context.dateOrder) ?? undefined;
    case "number": {
      const number = Number(value.replace(/\s/g, "").replace(",", "."));
      return Number.isFinite(number)
        ? number
        : undefined;
    }
    case "yesno": {
      const plain = plainText(value);
      if (plain === plainText(context.words("common.yes")) || YES.includes(plain)) return true;
      return plain === plainText(context.words("common.no")) || NO.includes(plain)
        ? false
        : undefined;
    }
    case "choice": {
      const plain = plainText(value);
      return column.options!.find(option =>
        plainText(option) === plain || plainText(context.words(column.words!(option))) === plain)
      ?? column.options!.find(option =>
        column.otherWords?.(option).some(word => plainText(context.words(word)) === plain));
    }
    default:
      return value;
  }
}

type Known = { identity: string; id: string | null; name: string; code: string; before: string; blocked: boolean };

/** Says when somebody who is here already does not have what the file asks for. */
function staffNote(current: StoredEntry, role: unknown, institutionId: string | undefined): SetupEntry["note"] {
  if (current.role !== role) return "other_role";
  if (current.role === "tenant_admin") return null;
  return institutionId && (current.institution_ids as string[]).includes(institutionId)
    ? null
    : "other_school";
}

/** Reads every sheet, compares it with the school, and finds what cannot be saved as it is. */
export function planSetup(inputs: SetupInput[], records: SchoolRecords, context: SetupContext): SetupEntry[] {
  const stored = storedEntries(records);
  const known: Partial<Record<SetupKey, Known[]>> = {};
  const yearIdentity = (id: unknown) => identityOf("years", records.years.find(year => year.id === id) ?? {});
  const entries: SetupEntry[] = [];

  for (const key of setupKeys) {
    const sheet = setupSheets[key];
    const existing = new Map(stored[key].map(entry => [
      identityOf(key, entry, yearIdentity(entry.academic_year_id)),
      entry,
    ]));
    const list = [...existing].map(([identity, entry]): Known => ({
      identity,
      id: entry.id,
      name: String(entry.name ?? ""),
      code: String(entry.code ?? ""),
      before: String(entry.name ?? ""),
      blocked: false,
    }));
    known[key] = list;

    const seen = new Set<string>();
    for (const { row, cells } of inputs.find(input => input.key === key)?.rows ?? []) {
      const issues: SetupIssue[] = [];
      const given: Record<string, unknown> = {};
      const references: Record<string, string> = {};

      for (const column of sheet.columns) {
        const value = cells[column.key]?.trim() ?? "";
        if (!value) continue;
        if (column.kind === "reference") {
          const plain = plainText(value);
          const found = known[column.sheet!]!.find(item => plainText(item.name) === plain)
            ?? known[column.sheet!]!.find(item => plainText(item.code) === plain)
            // Renamed on its own sheet, while this row still has the old name.
            ?? known[column.sheet!]!.find(item => plainText(item.before) === plain);
          if (!found) {
            issues.push({ column: column.key, problem: "unknown" });
          }
          else {
            if (found.blocked) issues.push({ column: column.key, problem: "depends" });
            references[column.key] = found.identity;
            given[column.key] = found.id ?? LATER;
          }
          continue;
        }
        const read = column.kind === "schools"
          ? readSchools(value, known.school!.flatMap(school => [school.name, school.code, school.before]), context)
          : readCell(column, value, context);
        if (read === undefined) {
          issues.push({
            column: column.key,
            problem: column.kind === "choice" || column.kind === "yesno" || column.kind === "schools"
              ? "unknown"
              : "invalid",
          });
        }
        else {
          given[column.key] = read;
        }
      }

      // People join the school the file belongs to, unless it says otherwise.
      if (key === "staff") given.institution_ids ??= [LATER];

      const identity = identityOf(key, given, references.academic_year_id);
      const current = existing.get(identity);
      for (const column of sheet.columns) {
        // Someone who is here already keeps what the file leaves empty.
        const filled = given[column.key] !== undefined || (current && current[column.key] !== null && current[column.key] !== undefined);
        if (column.required && !filled && !issues.some(issue => issue.column === column.key)) {
          issues.push({ column: column.key, problem: "required" });
        }
      }

      const base = key === "terms"
        ? { kind: context.periodKind }
        : {};
      const parsed = sheet.schema.safeParse({
        ...base,
        ...current,
        ...given,
      });
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const column = String(issue.path[0] ?? "");
          if (issues.some(item => item.column === column)) continue;
          issues.push({
            column: sheet.columns.some(item => item.key === column)
              ? column
              : null,
            problem: column === "code"
              ? "code"
              : column === "ends_on" || column === "age_to"
                ? "order"
                : "invalid",
          });
        }
      }
      if (identity && seen.has(identity)) {
        issues.push({
          column: sheet.columns.some(item => item.key === "code")
            ? "code"
            : key === "staff"
              ? "email"
              : "name",
          problem: "repeated",
        });
      }
      seen.add(identity);

      const body: Record<string, unknown> = parsed.success
        ? { ...parsed.data }
        : {};
      if (given.is_current !== undefined) body.is_current = given.is_current;
      const changes = current && key !== "staff"
        ? Object.keys(given).filter(column => ((column in body
            ? body[column]
            : given[column]) ?? null) !== (current[column] ?? null))
        : [];
      if (current?.closed && changes.length > 0) issues.push({ column: null, problem: "closed" });

      const entry: SetupEntry = {
        sheet: key,
        row,
        name: String(given.name ?? given.code ?? given.email ?? ""),
        identity,
        id: current?.id ?? null,
        state: issues.length > 0
          ? "blocked"
          : !current
              ? "new"
              : changes.length > 0
                ? "changed"
                : "same",
        issues,
        changes,
        body,
        references,
        note: key === "staff" && current
          ? staffNote(current, given.role, records.institution?.id)
          : null,
        cells,
      };
      entries.push(entry);
    }

    const own = entries.filter(entry => entry.sheet === key);
    if (key === "years") checkYears(own, records);
    if (key === "terms") checkTerms(own, entries, records);
    if (key === "campuses") checkCampuses(own, records);
    for (const entry of own) {
      const same = list.find(item => item.identity === entry.identity);
      const blocked = entry.state === "blocked" && !entry.id;
      // A new name is what the next sheets' dropdowns showed.
      if (same) {
        Object.assign(same, { name: entry.name || same.name });
      }
      else {
        list.push({
          identity: entry.identity,
          id: null,
          name: entry.name,
          code: String(entry.cells.code ?? ""),
          before: "",
          blocked,
        });
      }
    }
  }
  return entries;
}

function block(entry: SetupEntry, issue: SetupIssue) {
  entry.issues.push(issue);
  entry.state = "blocked";
}

/** Making a year current closes the one before it for good, so a file only names the first. */
function checkYears(entries: SetupEntry[], records: SchoolRecords) {
  const active = records.years.find(year => year.status === "active");
  let chosen = active?.id;
  for (const entry of entries) {
    if (entry.state === "blocked" || entry.body.is_current === undefined) continue;
    const isCurrent = entry.id !== null && entry.id === active?.id;
    if (entry.body.is_current === isCurrent) continue;
    if (!entry.body.is_current || chosen) block(entry, { column: "is_current", problem: "current" });
    else chosen = entry.identity;
  }
}

/** The school always has exactly one main campus. */
function checkCampuses(entries: SetupEntry[], records: SchoolRecords) {
  const main = records.institution?.campuses.find(campus => campus.is_main);
  const wanted = entries.filter(entry => entry.state !== "blocked" && entry.body.is_main === true && entry.id !== main?.id);
  for (const entry of wanted.slice(1)) block(entry, { column: "is_main", problem: "main_campus" });
  for (const entry of entries) {
    if (entry.state === "blocked") continue;
    if (entry.body.is_main && entry.body.status !== "active") block(entry, { column: "status", problem: "main_campus" });
    if (entry.id && entry.id === main?.id && entry.body.is_main === false) {
      if (wanted.length === 0) {
        block(entry, { column: "is_main", problem: "main_campus" });
      }
      else {
        // Making the other campus main already moves the mark.
        entry.changes = entry.changes.filter(change => change !== "is_main");
        if (entry.changes.length === 0) entry.state = "same";
      }
    }
  }
}

type Dates = { starts_on: string; ends_on: string };
export type PlannedTerm = Dates & { identity: string; name: string; entry: SetupEntry | null };

/** The terms of a year as they will be: those of the file, and stored ones the file does not name. */
export function plannedTerms(year: string, entries: SetupEntry[], records: SchoolRecords): PlannedTerm[] {
  const own = entries.filter(entry => entry.sheet === "terms" && entry.references.academic_year_id === year && entry.body.starts_on);
  const named = new Set(own.map(entry => entry.id));
  const stored = records.years.find(item => identityOf("years", item) === year)?.periods.filter(period => !named.has(period.id)) ?? [];
  return [
    ...own.map(entry => ({
      identity: entry.identity,
      name: entry.name,
      starts_on: String(entry.body.starts_on),
      ends_on: String(entry.body.ends_on),
      entry,
    })),
    ...stored.map(period => ({
      identity: period.id,
      name: period.name,
      starts_on: period.starts_on,
      ends_on: period.ends_on,
      entry: null,
    })),
  ].sort((a, b) => a.starts_on.localeCompare(b.starts_on));
}

function checkTerms(own: SetupEntry[], entries: SetupEntry[], records: SchoolRecords) {
  const years = new Set([
    ...own.map(entry => entry.references.academic_year_id ?? ""),
    ...entries.filter(entry => entry.sheet === "years").map(entry => entry.identity),
  ]);
  for (const year of years) {
    const planned = entries.find(entry => entry.sheet === "years" && entry.identity === year);
    const dates = planned?.body.starts_on
      ? planned.body as unknown as Dates
      : records.years.find(item => identityOf("years", item) === year);
    const terms = plannedTerms(year, own, records);
    for (const [index, term] of terms.entries()) {
      const outside = dates && !datesWithin(term, dates);
      if (term.entry) {
        if (outside) block(term.entry, { column: "starts_on", problem: "outside_year" });
        else if (terms.some((other, at) => at !== index && datesOverlap(term, other))) block(term.entry, { column: "starts_on", problem: "overlap" });
      }
      // A term the file does not name would fall outside the new dates.
      else if (outside && planned && planned.state !== "blocked") {
        block(planned, { column: null, problem: "year_change" });
      }
    }
  }
}
