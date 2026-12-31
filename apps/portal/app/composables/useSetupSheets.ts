import type { SchoolRecords, SetupColumn, SetupKey, Words } from "~/utils/setupSheets";
import type { TemplateColumn, TemplateForm, TemplateList, TemplateSheet } from "~/utils/workbookWriter";

const kinds: Partial<Record<SetupColumn["kind"], TemplateColumn["type"]>> = {
  code: "code",
  number: "number",
  date: "date",
};

/** The setup sheets in the page's language: their words, and the Excel files people fill in. */
export function useSetupSheets() {
  const { t, locale } = useI18n();
  const { user } = useUserSession();
  const { can } = usePermissions();
  const { current, institutions } = useCurrentInstitution();
  const { defaults, toBody, stageName } = useSchoolForm();
  const { learnerTemplate } = useLearnerSheet();
  const { save } = useExcel();

  /** Stages have the names of the school's own system, such as "Junior High School (JHS)". */
  const words: Words = (key) => {
    const [, system, stage] = /^settings\.schools\.stageNames\.(\w+)\.(\w+)$/.exec(key) ?? [];
    return system && stage
      ? stageName(...[
          system === "generic"
            ? current.value?.education_system ?? "ghana"
            : system,
          stage,
        ] as Parameters<typeof stageName>)
      : placeWords(key, locale.value) ?? t(key);
  };

  /** The sheets this person may save. */
  const allowed = computed<SetupKey[]>(() => setupKeys.filter(key => can(setupSheets[key].permission)));
  const canAddLearners = computed<boolean>(() => can("learners.manage"));

  /** Reads what is typed on another sheet of the same file, or lists what the school has. */
  function choices(sheet: SetupKey, included: SetupKey[], records: SchoolRecords): TemplateList {
    return included.includes(sheet)
      ? { sheet, column: "name" }
      : {
          values: storedEntries(records)[sheet].filter(entry => !entry.closed).map(entry => String(entry.name)),
        };
  }

  /** The file's own school first: that is also what an empty cell means. */
  function schoolWords(records: SchoolRecords): string[] {
    const others = institutions.value.filter(school => school.id !== records.institution?.id).map(school => school.name);
    return [
      t("setup.thisSchool"),
      ...others,
      ...(others.length > 0
        ? [
            t("schoolMenu.all"),
          ]
        : []),
    ];
  }

  function templateColumns(key: SetupKey, included: SetupKey[], records: SchoolRecords): TemplateColumn[] {
    return setupSheets[key].columns.map((column) => {
      const options = key === "staff" && column.key === "role" && user.value?.role !== "tenant_admin"
        // Only a tenant administrator can make another one.
        ? column.options!.filter(role => role !== "tenant_admin")
        : column.options;
      const list: TemplateList | undefined = column.kind === "choice"
        ? {
            values: column.sorted
              ? options!.map(option => words(column.words!(option))).sort((a, b) => a.localeCompare(b, locale.value))
              : options!.map(option => words(column.words!(option))),
          }
        : column.kind === "yesno"
          ? {
              values: [
                t("common.yes"),
                t("common.no"),
              ],
            }
          : column.kind === "reference"
            ? choices(column.sheet!, included, records)
            : column.kind === "schools"
              ? {
                  values: schoolWords(records),
                  // Several schools can be typed, with commas between them.
                  open: true,
                }
              : column.list && {
                values: [...column.list],
              };
      return {
        key: column.key,
        label: t(column.label),
        required: column.required,
        hint: column.hint
          ? t(column.hint)
          : list && t("placeholders.choose"),
        help: column.help && t(column.help),
        type: list
          ? "list"
          : kinds[column.kind],
        list,
        min: column.min,
        max: column.max,
        maxlength: column.maxlength,
        width: column.width,
        // The code of a class is only used once in its own year.
        unique: (column.key === "code" && key !== "classes") || (key === "staff" && column.key === "email") || (key === "years" && column.key === "name"),
      };
    });
  }

  /** `locked` protects what the school has already, so the file only adds to it. */
  function sheetFor(key: SetupKey, included: SetupKey[], records: SchoolRecords, locked = false): TemplateSheet | TemplateForm {
    const { name, about, capacity } = setupSheets[key];
    const base = {
      key,
      name: t(name),
      title: t(name),
      description: t(about),
      columns: templateColumns(key, included, records),
    };
    if (key === "school") {
      const usual = {
        ...toBody(defaults(null)),
        id: "",
        campuses: [],
      } as unknown as SchoolRecords["institution"];
      return {
        ...base,
        layout: "form",
        // A new school starts with suggestions, which can be changed.
        locked: locked && records.institution !== null,
        values: setupCells("school", { ...records, institution: records.institution ?? usual }, words)[0] ?? {},
      };
    }
    // Only people to invite belong on the staff sheet, so it always starts empty.
    const rows = key === "staff"
      ? []
      : setupCells(key, records, words);
    return {
      ...base,
      layout: "table",
      // Only where there is something to protect: pasting is easier on an open sheet.
      locked: locked && rows.length > 0,
      rows,
      capacity: Math.max(capacity, rows.length + 50),
      freeze: 2,
    };
  }

  /** One list (and what belongs to it), with dropdowns of what the school has. */
  function downloadList(key: SetupKey, records: SchoolRecords) {
    const included = listSheets(key);
    return save(
      {
        sheets: included.map(item => sheetFor(item, included, records)),
      },
      t("setup.fileName.list", {
        list: t(setupSheets[key].name),
      }),
    );
  }

  /** The whole school in one file, from the school itself to its learners. */
  function downloadAll(records: SchoolRecords) {
    const included = allowed.value;
    return save({
      guide: {
        name: t("setup.guide.name"),
        title: t("setup.guide.title", { school: records.institution?.name ?? t("setup.guide.newSchool") }),
        steps: ([
          "order",
          "lists",
          "existing",
          "upload",
        ] as const).map(step => t(`setup.guide.steps.${step}`)),
        legend: {
          required: `${t("setup.guide.required")} *`,
          optional: t("setup.guide.optional"),
          missing: t("setup.guide.missing"),
          repeated: t("setup.guide.repeated"),
        },
        headings: [
          t("setup.guide.sheet"),
          t("setup.guide.about"),
          t("setup.guide.filled"),
        ],
      },
      sheets: [
        ...included.map(key => sheetFor(key, included, records, true)),
        ...(canAddLearners.value
          ? [
              learnerTemplate({
                classes: choices("classes", included, records),
                houses: choices("houses", included, records),
                capacity: 2000,
              }),
            ]
          : []),
      ],
    }, t("setup.fileName.all"));
  }

  return {
    words,
    allowed,
    canAddLearners,
    downloadList,
    downloadAll,
  };
}
