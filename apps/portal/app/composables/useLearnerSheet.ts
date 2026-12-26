import type { SheetColumn, SheetContext } from "~/utils/learnerSheet";
import type { TemplateColumn, TemplateList, TemplateSheet } from "~/utils/workbookWriter";
import { guardianRelationshipSchema, learnerSexSchema, residencySchema } from "@athena/contracts";

/** Examples under the headings, and what the contract allows. */
const details: Partial<Record<string, { hint?: string; maxlength?: number; type?: TemplateColumn["type"]; width?: number }>> = {
  first_name: { hint: "placeholders.firstName", maxlength: 80, width: 20 },
  middle_name: { hint: "placeholders.middleName", maxlength: 80 },
  last_name: { hint: "placeholders.lastName", maxlength: 80, width: 20 },
  preferred_name: { maxlength: 80 },
  date_of_birth: { hint: "spreadsheet.dateHint", type: "date" },
  admission_number: { hint: "placeholders.admissionNumber", maxlength: 40, width: 20 },
  admission_date: { hint: "spreadsheet.dateHint", type: "date" },
  national_id: { hint: "placeholders.nationalId", maxlength: 60, width: 22 },
  religion: { hint: "placeholders.religion", maxlength: 60 },
  home_language: { maxlength: 60 },
  previous_school: { hint: "placeholders.previousSchool", maxlength: 160, width: 28 },
  exam_index_number: { hint: "placeholders.examIndex", maxlength: 40 },
  medical_notes: { maxlength: 2000, width: 28 },
  phone: { hint: "placeholders.phone", width: 20 },
  alt_phone: { width: 20 },
  email: { hint: "placeholders.email", width: 26 },
  occupation: { hint: "placeholders.occupation" },
  address: { hint: "placeholders.address", width: 34 },
};

/** ISO country codes: every pair of letters the browser knows a country name for. */
function countryNames(locales: string[]): Map<string, string> {
  const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  const names = new Map<string, string>();
  for (const locale of locales) {
    const display = new Intl.DisplayNames([locale], { type: "region", fallback: "none" });
    for (const first of letters) {
      for (const second of letters) {
        const name = display.of(first + second);
        // Retired codes keep their country's name: `FX` is France too, but only `FR` is a country now.
        if (name && new Intl.Locale(`und-${first}${second}`).region === first + second) names.set(plainText(name), first + second);
      }
    }
  }
  names.set("ghanaian", "GH");
  names.set("nigerian", "NG");
  return names;
}

/** Codes the browser has a name for that are not where someone is from. */
const notCountries = new Set([
  "EU",
  "EZ",
  "UN",
  "QO",
  "XA",
  "XB",
  "ZZ",
  "AC",
  "CP",
  "CQ",
  "DG",
  "EA",
  "IC",
  "TA",
]);

function camelCase(value: string): string {
  return value.replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase());
}

/** The headings and words of the learner spreadsheet in the page's language. */
export function useLearnerSheet() {
  const { t, locale } = useI18n();

  const labels = computed<Record<SheetColumn, string>>(() => Object.fromEntries(sheetColumns.map((column) => {
    const guardian = /^guardian_([12])_(\w+)$/.exec(column);
    if (guardian) {
      return [
        column,
        t("learners.import.guardianColumn", {
          number: guardian[1],
          field: t(`learners.guardian.${camelCase(guardian[2]!)}`).toLowerCase(),
        }),
      ];
    }
    if (column === "class") {
      return [
        column,
        t("learners.import.classColumn"),
      ];
    }
    if (column === "exam_index_number") {
      return [
        column,
        t("learners.form.examIndexGeneric"),
      ];
    }
    return [
      column,
      t(`learners.form.${camelCase(column)}`),
    ];
  })) as Record<SheetColumn, string>);

  const choiceLabel: SheetContext["choiceLabel"] = (kind, value) => t(kind === "relationship"
    ? `learners.relationships.${value}`
    : `learners.${kind}.${value}`);

  const { save } = useExcel();

  /** Country names in the page's language, from A to Z. */
  function countryChoices(): string[] {
    const names = new Intl.DisplayNames([locale.value], { type: "region", fallback: "none" });
    const codes = new Set(countryNames(["en"]).values());
    return [...codes]
      .filter(code => !notCountries.has(code))
      .flatMap(code => names.of(code) ?? [])
      .sort((a, b) => a.localeCompare(b, locale.value));
  }

  /** The learners sheet: filled with `rows`, or empty for people to fill in. */
  function learnerTemplate(options: {
    classes: TemplateList;
    houses: TemplateList;
    rows?: TemplateSheet["rows"];
    capacity?: number;
    /** What is wrong with each row, in a last column that an import leaves out. */
    notes?: string[];
    extra?: TemplateColumn[];
  }): TemplateSheet {
    const lists: Partial<Record<string, TemplateList>> = {
      sex: {
        values: learnerSexSchema.options.map(value => choiceLabel("sex", value)),
      },
      residency: {
        values: residencySchema.options.map(value => choiceLabel("residency", value)),
      },
      relationship: {
        values: guardianRelationshipSchema.options.map(value => choiceLabel("relationship", value)),
      },
      nationality: {
        values: countryChoices(),
      },
      class: options.classes,
      house: options.houses,
    };
    const columns = sheetColumns.map((column): TemplateColumn => {
      const field = column.replace(/^guardian_[12]_/, "");
      const list = lists[field];
      const about = details[field];
      const isGuardian = column !== field;
      const help = column === "admission_number"
        ? t("learners.import.help.admissionNumber")
        : isGuardian && ["first_name", "last_name", "phone"].includes(field)
          ? t("learners.import.help.guardian")
          : undefined;
      return {
        key: column,
        label: labels.value[column],
        required: requiredSheetColumns.includes(column),
        type: list
          ? "list"
          : about?.type,
        list,
        hint: list
          ? t("placeholders.choose")
          : about?.hint && t(about.hint),
        help,
        maxlength: about?.maxlength,
        width: about?.width,
        unique: column === "admission_number",
      };
    });
    return {
      layout: "table",
      key: "learners",
      name: t("nav.learners"),
      title: t("nav.learners"),
      description: t("learners.import.sheetDescription"),
      columns: [
        ...columns,
        ...(options.notes
          ? [
              {
                key: "result",
                label: t("learners.import.columns.result"),
                width: 60,
              },
            ]
          : []),
        ...(options.extra ?? []),
      ],
      rows: options.notes
        ? (options.rows ?? []).map((row, index) => ({ ...row, result: options.notes![index] ?? "" }))
        : options.rows ?? [],
      capacity: Math.max(options.capacity ?? 0, (options.rows?.length ?? 0) + 100),
      freeze: 3,
    };
  }

  function download(sheet: TemplateSheet, name: string) {
    return save({
      sheets: [sheet],
    }, name);
  }

  return {
    labels,
    choiceLabel,
    learnerTemplate,
    download,
    countries: () => countryNames([locale.value, "en"]),
  };
}
