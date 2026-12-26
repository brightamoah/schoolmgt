import type {
  AppLocale,
  BoardingType,
  CalendarStructure,
  EducationStage,
  EducationSystem,
  GenderPolicy,
  GroupTerm,
  Institution,
  InstitutionInput,
  InstitutionStatus,
  InstitutionType,
  LevelTerm,
  OwnershipType,
  SubjectTerm,
} from "@athena/contracts";
import type { SelectItem } from "@nuxt/ui";
import {
  boardingTypeSchema,
  calendarStructureSchema,
  educationSystemSchema,
  genderPolicySchema,
  groupTermSchema,
  institutionStatusSchema,
  institutionTypeSchema,
  levelTermSchema,
  ownershipTypeSchema,
  subjectTermSchema,
} from "@athena/contracts";

/** Sentinel for "not set" in selects, because select menu items cannot carry `null`. */
export const NOT_SET = "none";

export interface SchoolState {
  name: string;
  code: string;
  type: InstitutionType;
  system: EducationSystem;
  stages: EducationStage[];
  levelTerm: LevelTerm;
  groupTerm: GroupTerm;
  subjectTerm: SubjectTerm;
  ownership: OwnershipType | typeof NOT_SET;
  genderPolicy: GenderPolicy | typeof NOT_SET;
  boarding: BoardingType | typeof NOT_SET;
  registrationNumber: string;
  calendarStructure: CalendarStructure;
  status: InstitutionStatus;
  timezone: string;
  currency: string;
  locale: AppLocale;
  email: string;
  phone: string;
  website: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  district: string;
  region: string;
  postalCode: string;
  countryCode: string;
}

/** Form state, field data and select items shared by the setup wizard and the edit panel. */
export function useSchoolForm() {
  const { t, te, locales, locale } = useI18n();
  const { data: tenantContext } = useNuxtData<{ data?: { timezone?: string } }>("tenant-context");

  function defaults(institution: Institution | null): SchoolState {
    const browserZone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    return {
      name: institution?.name ?? "",
      code: institution?.code ?? "",
      type: institution?.type ?? "basic",
      system: institution?.education_system ?? "ghana",
      stages: institution?.stages ?? [],
      levelTerm: institution?.level_term ?? "class",
      groupTerm: institution?.group_term ?? "stream",
      subjectTerm: institution?.subject_term ?? "subject",
      ownership: institution?.ownership ?? NOT_SET,
      genderPolicy: institution?.gender_policy ?? NOT_SET,
      boarding: institution?.boarding ?? NOT_SET,
      registrationNumber: institution?.registration_number ?? "",
      calendarStructure: institution?.calendar_structure ?? "terms",
      status: institution?.status ?? "active",
      timezone: institution?.timezone ?? tenantContext.value?.data?.timezone ?? browserZone ?? "UTC",
      currency: institution?.currency ?? "",
      locale: institution?.locale ?? (locale.value as AppLocale),
      email: institution?.email ?? "",
      phone: institution?.phone ?? "",
      website: institution?.website ?? "",
      addressLine1: institution?.address_line1 ?? "",
      addressLine2: institution?.address_line2 ?? "",
      city: institution?.city ?? "",
      district: institution?.district ?? "",
      region: institution?.region ?? "",
      postalCode: institution?.postal_code ?? "",
      countryCode: institution?.country_code ?? "",
    };
  }

  function optional<T extends string>(value: T | typeof NOT_SET): T | null {
    return value === NOT_SET
      ? null
      : value as T;
  }

  /** Request body for create and update (snake_case, as the contracts expect). */
  function toBody(state: SchoolState) {
    return {
      name: state.name,
      code: state.code,
      type: state.type,
      education_system: state.system,
      stages: state.stages,
      level_term: state.levelTerm,
      group_term: state.groupTerm,
      subject_term: state.subjectTerm,
      ownership: optional(state.ownership),
      gender_policy: optional(state.genderPolicy),
      boarding: optional(state.boarding),
      registration_number: state.registrationNumber,
      calendar_structure: state.calendarStructure,
      status: state.status,
      timezone: state.timezone,
      currency: state.currency,
      locale: state.locale,
      email: state.email,
      phone: state.phone,
      website: state.website,
      address_line1: state.addressLine1,
      address_line2: state.addressLine2,
      city: state.city,
      district: state.district,
      region: state.region,
      postal_code: state.postalCode,
      country_code: state.countryCode,
    } satisfies Record<keyof InstitutionInput, unknown>;
  }

  function enumItems(values: readonly string[], prefix: string, withNotSet = false): SelectItem[] {
    const items: SelectItem[] = values.map(value => ({
      label: t(`${prefix}.${value}`),
      value,
    }));
    return withNotSet
      ? [
          {
            label: t("settings.schools.notSet"),
            value: NOT_SET,
          },
          ...items,
        ]
      : items;
  }

  const typeItems = computed<SelectItem[]>(() => enumItems(institutionTypeSchema.options, "settings.schools.types"));
  const calendarItems = computed<SelectItem[]>(() => enumItems(calendarStructureSchema.options, "settings.schools.calendars"));
  const statusItems = computed<SelectItem[]>(() => enumItems(institutionStatusSchema.options, "settings.schools.statuses"));
  const ownershipItems = computed<SelectItem[]>(() => enumItems(ownershipTypeSchema.options, "settings.schools.ownerships", true));
  const genderItems = computed<SelectItem[]>(() => enumItems(genderPolicySchema.options, "settings.schools.genderPolicies", true));
  const boardingItems = computed<SelectItem[]>(() => enumItems(boardingTypeSchema.options, "settings.schools.boardingTypes", true));
  const systemItems = computed(() => educationSystemSchema.options.map(value => ({
    label: t(`settings.schools.systems.${value}.label`),
    description: t(`settings.schools.systems.${value}.hint`),
    value,
  })));
  const levelTermItems = computed<SelectItem[]>(() => levelTermSchema.options.map(value => ({
    label: t(`academics.vocab.level.${value}.one`),
    value,
  })));
  const groupTermItems = computed<SelectItem[]>(() => groupTermSchema.options.map(value => ({
    label: t(`academics.vocab.group.${value}.one`),
    value,
  })));
  const subjectTermItems = computed<SelectItem[]>(() => subjectTermSchema.options.map(value => ({
    label: t(`academics.vocab.subject.${value}.one`),
    value,
  })));
  const localeItems = computed<SelectItem[]>(() =>
    locales.value.map(item => ({ label: item.name ?? item.code, value: item.code })),
  );

  /** "Junior High School (JHS)" for Ghana, "Key Stage 3" for British, "Lower secondary" otherwise. */
  function stageName(system: EducationSystem, stage: EducationStage): string {
    const key = `settings.schools.stageNames.${system}.${stage}`;
    return te(key)
      ? t(key)
      : t(`settings.schools.stageNames.generic.${stage}`);
  }

  function supported(key: "timeZone" | "currency"): string[] {
    return typeof Intl.supportedValuesOf === "function"
      ? Intl.supportedValuesOf(key)
      : [];
  }

  function timeZones(current: string): string[] {
    return Array.from(new Set([
      "UTC",
      ...supported("timeZone"),
      current,
    ]));
  }

  function currencies(current: string): string[] {
    return Array.from(new Set([
      ...supported("currency"),
      current,
    ].filter(Boolean)));
  }

  return {
    defaults,
    toBody,
    stageName,
    timeZones,
    currencies,
    typeItems,
    calendarItems,
    statusItems,
    ownershipItems,
    genderItems,
    boardingItems,
    systemItems,
    levelTermItems,
    groupTermItems,
    subjectTermItems,
    localeItems,
  };
}

const LEVEL_CODE = /^[A-Z0-9][A-Z0-9._-]{0,23}$/;

/**
 * Problems in a level list before it is sent: blank names, invalid codes and codes used twice.
 * Returns the duplicated codes and whether everything else is filled in.
 */
export function checkLevelDrafts(levels: Array<{ code: string; name: string }>) {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  let complete = true;
  for (const level of levels) {
    const code = level.code.trim().toUpperCase();
    if (!level.name.trim() || !LEVEL_CODE.test(code)) complete = false;
    if (seen.has(code)) duplicates.add(code);
    seen.add(code);
  }
  return {
    duplicates: [...duplicates],
    complete,
  };
}
