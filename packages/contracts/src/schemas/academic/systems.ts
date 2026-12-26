import { z } from "zod";

/**
 * Education systems and their stages. A school picks a system (Ghana GES, Nigeria, British,
 * American, IB, Francophone or custom), the stages it runs (creche → SHS, for example) and a
 * naming style for each stage ("Primary 1–6", "Basic 1–6" or "Class 1–6"). The catalogue only
 * suggests levels; the school edits names, codes and exams before anything is saved, and can
 * rename everything later.
 */

/** Mirrors `tenant.education_system`. */
export const educationSystemSchema = z.enum([
  "ghana",
  "nigeria",
  "british",
  "american",
  "ib",
  "francophone",
  "custom",
]);
export type EducationSystem = z.infer<typeof educationSystemSchema>;

/** Mirrors `tenant.education_stage`. Generic keys; each system names them its own way. */
export const educationStageSchema = z.enum([
  "creche",
  "nursery",
  "kindergarten",
  "primary",
  "lower_secondary",
  "upper_secondary",
  "sixth_form",
  "tertiary",
  "vocational",
]);
export type EducationStage = z.infer<typeof educationStageSchema>;

/** Mirrors `tenant.level_term`: what the school calls a level (Class 3, Grade 3, Form 2, Year 9). */
export const levelTermSchema = z.enum([
  "class",
  "grade",
  "form",
  "year",
  "level",
  "stage",
  "age_group",
]);
export type LevelTerm = z.infer<typeof levelTermSchema>;

/** Mirrors `tenant.group_term`: what the school calls a teaching group (Class 3A, Stream B, JSS1 Gold arm). */
export const groupTermSchema = z.enum([
  "class",
  "stream",
  "section",
  "arm",
  "form",
  "homeroom",
  "group",
  "cohort",
  "room",
]);
export type GroupTerm = z.infer<typeof groupTermSchema>;

/** Mirrors `tenant.subject_term`. */
export const subjectTermSchema = z.enum([
  "subject",
  "course",
  "learning_area",
  "unit",
  "module",
]);
export type SubjectTerm = z.infer<typeof subjectTermSchema>;

/** Mirrors `tenant.ownership_type`. */
export const ownershipTypeSchema = z.enum([
  "public",
  "private",
  "mission",
  "community",
  "international",
]);
export type OwnershipType = z.infer<typeof ownershipTypeSchema>;

/** Mirrors `tenant.student_gender_policy`. */
export const genderPolicySchema = z.enum(["mixed", "boys", "girls"]);
export type GenderPolicy = z.infer<typeof genderPolicySchema>;

/** Mirrors `tenant.boarding_type`. */
export const boardingTypeSchema = z.enum(["day", "boarding", "day_and_boarding"]);
export type BoardingType = z.infer<typeof boardingTypeSchema>;

/** One suggested level, as the school will see it before saving. */
export interface LevelDraft {
  stage: EducationStage;
  code: string;
  name: string;
  age_from: number | null;
  age_to: number | null;
  /** National or board exam written at the end of this level, for example `BECE`. */
  external_exam: string | null;
}

/** One way of naming a stage's levels, for example "Basic 1–6". */
export interface StageStyle {
  key: string;
  levels: LevelDraft[];
}

/** One suggested programme (an SHS elective track, a diploma). */
export interface ProgrammeDraft {
  code: string;
  name: string;
  award: string | null;
}

interface NumberedOptions {
  stage: EducationStage;
  label: string;
  code: string;
  from: number;
  to: number;
  firstAge?: number | null;
  /** Exam written at the end of the last level. */
  exam?: string | null;
  /** Use "Level 100" style numbering (step 100). */
  step?: number;
  /** Number shown in names when it differs from the code number (Basic 7 for JHS 1). */
  nameFrom?: number;
}

function numbered(options: NumberedOptions): LevelDraft[] {
  const { stage, label, code, from, to, firstAge = null, exam = null, step = 1, nameFrom } = options;
  const levels: LevelDraft[] = [];
  for (let n = from; n <= to; n++) {
    const index = n - from;
    const age = firstAge === null
      ? null
      : firstAge + index;
    const shown = nameFrom === undefined
      ? n * step
      : nameFrom + index;
    levels.push({
      stage,
      code: `${code}${n * step}`,
      name: `${label} ${shown}`,
      age_from: age,
      age_to: age === null
        ? null
        : age + 1,
      external_exam: n === to
        ? exam
        : null,
    });
  }
  return levels;
}

function named(
  stage: EducationStage,
  entries: Array<[code: string, name: string, ageFrom: number | null, exam?: string]>,
): LevelDraft[] {
  return entries.map(([code, name, ageFrom, exam]) => ({
    stage,
    code,
    name,
    age_from: ageFrom,
    age_to: ageFrom === null
      ? null
      : ageFrom + 1,
    external_exam: exam ?? null,
  }));
}

const tertiaryStyles: StageStyle[] = [
  {
    key: "level_100",
    levels: numbered({
      stage: "tertiary",
      label: "Level",
      code: "L",
      from: 1,
      to: 4,
      step: 100,
    }),
  },
  {
    key: "year",
    levels: numbered({
      stage: "tertiary",
      label: "Year",
      code: "YR",
      from: 1,
      to: 4,
    }),
  },
  {
    key: "diploma",
    levels: numbered({
      stage: "tertiary",
      label: "Level",
      code: "L",
      from: 1,
      to: 2,
      step: 100,
    }),
  },
];

const vocationalStyles: StageStyle[] = [
  {
    key: "tvet_qualifications",
    levels: named("vocational", [
      ["PRO1", "Proficiency I", null],
      ["PRO2", "Proficiency II", null],
      ["CERT1", "Certificate I", null],
      ["CERT2", "Certificate II", null],
    ]),
  },
  {
    key: "year",
    levels: numbered({
      stage: "vocational",
      label: "Year",
      code: "VY",
      from: 1,
      to: 3,
    }),
  },
  {
    key: "level",
    levels: numbered({
      stage: "vocational",
      label: "Level",
      code: "LV",
      from: 1,
      to: 4,
    }),
  },
];

/**
 * Naming styles for each stage of each system. The first style is the default. Ages are typical
 * entry ages; exams are the usual national or board exam at the end of the stage.
 */
export const stageCatalog: Record<EducationSystem, Partial<Record<EducationStage, StageStyle[]>>> = {
  ghana: {
    creche: [
      {
        key: "creche",
        levels: named("creche", [
          ["CR", "Creche", 0],
        ]),
      },
      {
        key: "daycare",
        levels: named("creche", [
          ["DC", "Daycare", 0],
        ]),
      },
      {
        key: "infants_toddlers",
        levels: named("creche", [
          ["INF", "Infants", 0],
          ["TOD", "Toddlers", 1],
        ]),
      },
    ],
    nursery: [
      {
        key: "nursery",
        levels: numbered({
          stage: "nursery",
          label: "Nursery",
          code: "N",
          from: 1,
          to: 2,
          firstAge: 2,
        }),
      },
      {
        key: "preschool",
        levels: named("nursery", [
          ["PRE", "Pre-school", 2],
        ]),
      },
    ],
    kindergarten: [
      {
        key: "kg",
        levels: numbered({
          stage: "kindergarten",
          label: "KG",
          code: "KG",
          from: 1,
          to: 2,
          firstAge: 4,
        }),
      },
      {
        key: "kindergarten",
        levels: numbered({
          stage: "kindergarten",
          label: "Kindergarten",
          code: "KG",
          from: 1,
          to: 2,
          firstAge: 4,
        }),
      },
    ],
    primary: [
      {
        key: "primary",
        levels: numbered({
          stage: "primary",
          label: "Primary",
          code: "P",
          from: 1,
          to: 6,
          firstAge: 6,
        }),
      },
      {
        key: "basic",
        levels: numbered({
          stage: "primary",
          label: "Basic",
          code: "B",
          from: 1,
          to: 6,
          firstAge: 6,
        }),
      },
      {
        key: "class",
        levels: numbered({
          stage: "primary",
          label: "Class",
          code: "C",
          from: 1,
          to: 6,
          firstAge: 6,
        }),
      },
      {
        key: "grade",
        levels: numbered({
          stage: "primary",
          label: "Grade",
          code: "G",
          from: 1,
          to: 6,
          firstAge: 6,
        }),
      },
    ],
    lower_secondary: [
      {
        key: "jhs",
        levels: numbered({
          stage: "lower_secondary",
          label: "JHS",
          code: "JHS",
          from: 1,
          to: 3,
          firstAge: 12,
          exam: "BECE",
        }),
      },
      {
        key: "basic",
        levels: numbered({
          stage: "lower_secondary",
          label: "Basic",
          code: "B",
          from: 7,
          to: 9,
          firstAge: 12,
          exam: "BECE",
        }),
      },
      {
        key: "form",
        levels: numbered({
          stage: "lower_secondary",
          label: "Form",
          code: "JHS",
          from: 1,
          to: 3,
          firstAge: 12,
          exam: "BECE",
        }),
      },
    ],
    upper_secondary: [
      {
        key: "shs",
        levels: numbered({
          stage: "upper_secondary",
          label: "SHS",
          code: "SHS",
          from: 1,
          to: 3,
          firstAge: 15,
          exam: "WASSCE",
        }),
      },
      {
        key: "form",
        levels: numbered({
          stage: "upper_secondary",
          label: "Form",
          code: "SHS",
          from: 1,
          to: 3,
          firstAge: 15,
          exam: "WASSCE",
        }),
      },
      {
        key: "year",
        levels: numbered({
          stage: "upper_secondary",
          label: "Year",
          code: "SHS",
          from: 1,
          to: 3,
          firstAge: 15,
          exam: "WASSCE",
        }),
      },
    ],
    tertiary: tertiaryStyles,
    vocational: vocationalStyles,
  },
  nigeria: {
    creche: [
      {
        key: "creche",
        levels: named("creche", [
          ["CR", "Creche", 0],
        ]),
      },
    ],
    nursery: [
      {
        key: "nursery",
        levels: numbered({
          stage: "nursery",
          label: "Nursery",
          code: "N",
          from: 1,
          to: 2,
          firstAge: 3,
        }),
      },
      {
        key: "pre_nursery",
        levels: named("nursery", [
          ["PN", "Pre-Nursery", 2],
          ["N1", "Nursery 1", 3],
          ["N2", "Nursery 2", 4],
        ]),
      },
    ],
    kindergarten: [
      {
        key: "kg",
        levels: named("kindergarten", [
          ["KG", "Kindergarten", 5],
        ]),
      },
    ],
    primary: [
      {
        key: "primary",
        levels: numbered({
          stage: "primary",
          label: "Primary",
          code: "P",
          from: 1,
          to: 6,
          firstAge: 6,
          exam: "Common Entrance",
        }),
      },
      {
        key: "basic",
        levels: numbered({
          stage: "primary",
          label: "Basic",
          code: "B",
          from: 1,
          to: 6,
          firstAge: 6,
          exam: "Common Entrance",
        }),
      },
    ],
    lower_secondary: [
      {
        key: "jss",
        levels: numbered({
          stage: "lower_secondary",
          label: "JSS",
          code: "JSS",
          from: 1,
          to: 3,
          firstAge: 12,
          exam: "BECE",
        }),
      },
      {
        key: "basic",
        levels: numbered({
          stage: "lower_secondary",
          label: "Basic",
          code: "B",
          from: 7,
          to: 9,
          firstAge: 12,
          exam: "BECE",
        }),
      },
    ],
    upper_secondary: [
      {
        key: "sss",
        levels: numbered({
          stage: "upper_secondary",
          label: "SSS",
          code: "SSS",
          from: 1,
          to: 3,
          firstAge: 15,
          exam: "WASSCE / NECO",
        }),
      },
      {
        key: "ss",
        levels: numbered({
          stage: "upper_secondary",
          label: "SS",
          code: "SS",
          from: 1,
          to: 3,
          firstAge: 15,
          exam: "WASSCE / NECO",
        }),
      },
    ],
    tertiary: [
      {
        key: "level_100",
        levels: numbered({
          stage: "tertiary",
          label: "Level",
          code: "L",
          from: 1,
          to: 4,
          step: 100,
        }),
      },
      {
        key: "year",
        levels: numbered({
          stage: "tertiary",
          label: "Year",
          code: "YR",
          from: 1,
          to: 4,
        }),
      },
    ],
    vocational: vocationalStyles,
  },
  british: {
    creche: [
      {
        key: "toddlers",
        levels: named("creche", [
          ["TOD", "Toddlers", 1],
          ["PN", "Pre-Nursery", 2],
        ]),
      },
    ],
    nursery: [
      {
        key: "fs1",
        levels: named("nursery", [
          ["FS1", "Nursery", 3],
        ]),
      },
    ],
    kindergarten: [
      {
        key: "reception",
        levels: named("kindergarten", [
          ["FS2", "Reception", 4],
        ]),
      },
    ],
    primary: [
      {
        key: "year",
        levels: numbered({
          stage: "primary",
          label: "Year",
          code: "Y",
          from: 1,
          to: 6,
          firstAge: 5,
          exam: "Checkpoint",
        }),
      },
    ],
    lower_secondary: [
      {
        key: "year",
        levels: numbered({
          stage: "lower_secondary",
          label: "Year",
          code: "Y",
          from: 7,
          to: 9,
          firstAge: 11,
          exam: "Checkpoint",
        }),
      },
    ],
    upper_secondary: [
      {
        key: "year",
        levels: numbered({
          stage: "upper_secondary",
          label: "Year",
          code: "Y",
          from: 10,
          to: 11,
          firstAge: 14,
          exam: "IGCSE",
        }),
      },
    ],
    sixth_form: [
      {
        key: "year",
        levels: numbered({
          stage: "sixth_form",
          label: "Year",
          code: "Y",
          from: 12,
          to: 13,
          firstAge: 16,
          exam: "A Level",
        }),
      },
      {
        key: "as_a2",
        levels: named("sixth_form", [
          ["AS", "AS Level", 16],
          ["A2", "A2 Level", 17, "A Level"],
        ]),
      },
    ],
    tertiary: tertiaryStyles.slice(1),
    vocational: vocationalStyles.slice(1),
  },
  american: {
    creche: [
      {
        key: "preschool",
        levels: named("creche", [
          ["TOD", "Toddlers", 1],
          ["PS", "Preschool", 2],
        ]),
      },
    ],
    nursery: [
      {
        key: "pre_k",
        levels: named("nursery", [
          ["PK", "Pre-K", 4],
        ]),
      },
    ],
    kindergarten: [
      {
        key: "k",
        levels: named("kindergarten", [
          ["K", "Kindergarten", 5],
        ]),
      },
    ],
    primary: [
      {
        key: "grade",
        levels: numbered({
          stage: "primary",
          label: "Grade",
          code: "G",
          from: 1,
          to: 5,
          firstAge: 6,
        }),
      },
    ],
    lower_secondary: [
      {
        key: "grade",
        levels: numbered({
          stage: "lower_secondary",
          label: "Grade",
          code: "G",
          from: 6,
          to: 8,
          firstAge: 11,
        }),
      },
    ],
    upper_secondary: [
      {
        key: "grade",
        levels: numbered({
          stage: "upper_secondary",
          label: "Grade",
          code: "G",
          from: 9,
          to: 12,
          firstAge: 14,
        }),
      },
      {
        key: "class_year",
        levels: named("upper_secondary", [
          ["G9", "Freshman", 14],
          ["G10", "Sophomore", 15],
          ["G11", "Junior", 16],
          ["G12", "Senior", 17],
        ]),
      },
    ],
    tertiary: [
      {
        key: "class_year",
        levels: named("tertiary", [
          ["YR1", "Freshman", null],
          ["YR2", "Sophomore", null],
          ["YR3", "Junior", null],
          ["YR4", "Senior", null],
        ]),
      },
      {
        key: "year",
        levels: numbered({
          stage: "tertiary",
          label: "Year",
          code: "YR",
          from: 1,
          to: 4,
        }),
      },
    ],
    vocational: vocationalStyles.slice(1),
  },
  ib: {
    nursery: [
      {
        key: "early_years",
        levels: numbered({
          stage: "nursery",
          label: "Early Years",
          code: "EY",
          from: 1,
          to: 2,
          firstAge: 3,
        }),
      },
    ],
    kindergarten: [
      {
        key: "k",
        levels: named("kindergarten", [
          ["K", "Kindergarten", 5],
        ]),
      },
    ],
    primary: [
      {
        key: "grade",
        levels: numbered({
          stage: "primary",
          label: "Grade",
          code: "G",
          from: 1,
          to: 5,
          firstAge: 6,
        }),
      },
      {
        key: "pyp",
        levels: numbered({
          stage: "primary",
          label: "PYP",
          code: "PYP",
          from: 1,
          to: 5,
          firstAge: 6,
        }),
      },
    ],
    lower_secondary: [
      {
        key: "myp",
        levels: numbered({
          stage: "lower_secondary",
          label: "MYP",
          code: "MYP",
          from: 1,
          to: 3,
          firstAge: 11,
        }),
      },
    ],
    upper_secondary: [
      {
        key: "myp",
        levels: numbered({
          stage: "upper_secondary",
          label: "MYP",
          code: "MYP",
          from: 4,
          to: 5,
          firstAge: 14,
        }),
      },
    ],
    sixth_form: [
      {
        key: "dp",
        levels: numbered({
          stage: "sixth_form",
          label: "DP",
          code: "DP",
          from: 1,
          to: 2,
          firstAge: 16,
          exam: "IB Diploma",
        }),
      },
    ],
  },
  francophone: {
    creche: [
      {
        key: "creche",
        levels: named("creche", [
          ["CRE", "Crèche", 0],
        ]),
      },
    ],
    kindergarten: [
      {
        key: "maternelle",
        levels: named("kindergarten", [
          ["PS", "Petite section", 3],
          ["MS", "Moyenne section", 4],
          ["GS", "Grande section", 5],
        ]),
      },
    ],
    primary: [
      {
        key: "elementaire",
        levels: named("primary", [
          ["CP", "CP", 6],
          ["CE1", "CE1", 7],
          ["CE2", "CE2", 8],
          ["CM1", "CM1", 9],
          ["CM2", "CM2", 10, "CEPE"],
        ]),
      },
    ],
    lower_secondary: [
      {
        key: "college",
        levels: named("lower_secondary", [
          ["6E", "6e", 11],
          ["5E", "5e", 12],
          ["4E", "4e", 13],
          ["3E", "3e", 14, "BEPC / Brevet"],
        ]),
      },
    ],
    upper_secondary: [
      {
        key: "lycee",
        levels: named("upper_secondary", [
          ["2ND", "Seconde", 15],
          ["1RE", "Première", 16],
          ["TLE", "Terminale", 17, "Baccalauréat"],
        ]),
      },
    ],
    tertiary: [
      {
        key: "licence",
        levels: named("tertiary", [
          ["L1", "Licence 1", null],
          ["L2", "Licence 2", null],
          ["L3", "Licence 3", null],
        ]),
      },
    ],
    vocational: vocationalStyles.slice(1),
  },
  custom: {},
};

/** Stages a system offers, in teaching order. */
export function systemStages(system: EducationSystem): EducationStage[] {
  const catalog = stageCatalog[system];
  return educationStageSchema.options.filter(stage => (catalog[stage]?.length ?? 0) > 0);
}

/** Naming styles for one stage of a system; empty for custom systems. */
export function stageStyles(system: EducationSystem, stage: EducationStage): StageStyle[] {
  return stageCatalog[system][stage] ?? [];
}

/** Suggested levels for the chosen stages and styles, first to last. */
export function suggestLevels(
  system: EducationSystem,
  stages: EducationStage[],
  styles: Partial<Record<EducationStage, string>> = {},
): LevelDraft[] {
  const chosen = new Set(stages);
  return educationStageSchema.options
    .filter(stage => chosen.has(stage))
    .flatMap((stage) => {
      const options = stageStyles(system, stage);
      const style = options.find(option => option.key === styles[stage]) ?? options[0];
      return (style?.levels ?? []).map(level => ({ ...level }));
    });
}

/** Ghana SHS elective programmes (NaCCA / GES); Nigeria SSS departments. Schools edit freely. */
export const programmeCatalog: Partial<Record<EducationSystem, ProgrammeDraft[]>> = {
  ghana: [
    { code: "GSCI", name: "General Science", award: "WASSCE" },
    { code: "GART", name: "General Arts", award: "WASSCE" },
    { code: "BUS", name: "Business", award: "WASSCE" },
    { code: "HEC", name: "Home Economics", award: "WASSCE" },
    { code: "VART", name: "Visual Arts", award: "WASSCE" },
    { code: "AGR", name: "Agricultural Science", award: "WASSCE" },
    { code: "TECH", name: "Technical", award: "WASSCE" },
  ],
  nigeria: [
    { code: "SCI", name: "Science", award: "WASSCE / NECO" },
    { code: "ART", name: "Arts", award: "WASSCE / NECO" },
    { code: "COM", name: "Commercial", award: "WASSCE / NECO" },
  ],
};

/** Programmes worth suggesting: only when the school runs senior secondary in a system that streams. */
export function suggestProgrammes(system: EducationSystem, stages: EducationStage[]): ProgrammeDraft[] {
  if (!stages.includes("upper_secondary")) return [];
  return (programmeCatalog[system] ?? []).map(programme => ({ ...programme }));
}

type InstitutionKind = "early_years" | "basic" | "primary" | "secondary" | "combined" | "tvet" | "college" | "university" | "training";

const schoolStages: Record<"early_years" | "basic" | "primary" | "secondary" | "combined", EducationStage[]> = {
  early_years: ["creche", "nursery", "kindergarten"],
  basic: [
    "creche",
    "nursery",
    "kindergarten",
    "primary",
    "lower_secondary",
  ],
  primary: ["kindergarten", "primary"],
  secondary: ["lower_secondary", "upper_secondary"],
  combined: [
    "creche",
    "nursery",
    "kindergarten",
    "primary",
    "lower_secondary",
    "upper_secondary",
    "sixth_form",
  ],
};

/**
 * Stages a new school of this kind usually runs. Ghanaian and Nigerian senior high schools stand
 * alone, so "secondary" means SHS/SSS only there; British and IB secondary schools include sixth form.
 */
export function defaultStages(system: EducationSystem, kind: InstitutionKind): EducationStage[] {
  let stages: EducationStage[];
  switch (kind) {
    case "tvet":
    case "training":
      stages = ["vocational"];
      break;
    case "college":
    case "university":
      stages = ["tertiary"];
      break;
    case "secondary":
      stages = system === "ghana"
        ? ["upper_secondary"]
        : system === "british" || system === "ib"
          ? ["lower_secondary", "upper_secondary", "sixth_form"]
          : schoolStages.secondary;
      break;
    default:
      stages = schoolStages[kind];
  }
  const offered = new Set(systemStages(system));
  return system === "custom"
    ? stages
    : stages.filter(stage => offered.has(stage));
}

export interface Vocabulary {
  level_term: LevelTerm;
  group_term: GroupTerm;
  subject_term: SubjectTerm;
}

/** The words a school of this kind usually uses; editable on the school. */
export function defaultVocabulary(system: EducationSystem, kind: InstitutionKind): Vocabulary {
  if (kind === "early_years") return { level_term: "age_group", group_term: "room", subject_term: "learning_area" };
  if (kind === "tvet" || kind === "training") return { level_term: "level", group_term: "cohort", subject_term: "module" };
  if (kind === "college" || kind === "university") {
    return {
      level_term: system === "ghana" || system === "nigeria"
        ? "level"
        : "year",
      group_term: "group",
      subject_term: "course",
    };
  }

  switch (system) {
    case "ghana":
      return kind === "secondary"
        ? { level_term: "form", group_term: "class", subject_term: "subject" }
        : { level_term: "class", group_term: "stream", subject_term: "subject" };
    case "nigeria":
      return { level_term: "class", group_term: "arm", subject_term: "subject" };
    case "british":
      return { level_term: "year", group_term: "form", subject_term: "subject" };
    case "american":
    case "ib":
      return { level_term: "grade", group_term: "homeroom", subject_term: "subject" };
    case "francophone":
      return { level_term: "class", group_term: "group", subject_term: "subject" };
    default:
      return { level_term: "grade", group_term: "class", subject_term: "subject" };
  }
}
