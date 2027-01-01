import { z } from "zod";
import { levelDraftSchema, programmeDraftSchema } from "../academic/drafts";
import {
  boardingTypeSchema,
  educationStageSchema,
  educationSystemSchema,
  genderPolicySchema,
  groupTermSchema,
  levelTermSchema,
  ownershipTypeSchema,
  subjectTermSchema,
} from "../academic/systems";
import {
  apiEnvelopeSchema,
  appLocaleSchema,
  catalogCodeSchema,
  optionalTextSchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";
import { permissionSchema } from "../identity/permissions";
import { moduleKeySchema } from "./modules";
import { timeZoneSchema } from "./settings";

/** Mirrors `tenant.institution_type`. Drives defaults (levels, calendar, wording), never hard rules. */
export const institutionTypeSchema = z.enum([
  "early_years",
  "basic",
  "primary",
  "secondary",
  "combined",
  "tvet",
  "college",
  "university",
  "training",
]);

export type InstitutionType = z.infer<typeof institutionTypeSchema>;

/** Mirrors `tenant.calendar_structure`. */
export const calendarStructureSchema = z.enum([
  "terms",
  "semesters",
  "trimesters",
  "quarters",
  "blocks",
  "rolling",
  "year_round",
]);

export type CalendarStructure = z.infer<typeof calendarStructureSchema>;

/** The calendar most institutions of each type start with. */
export const defaultCalendarStructure: Record<InstitutionType, CalendarStructure> = {
  early_years: "year_round",
  basic: "terms",
  primary: "terms",
  secondary: "terms",
  combined: "terms",
  tvet: "semesters",
  college: "semesters",
  university: "semesters",
  training: "rolling",
};

/**
 * Calendar suggestion that also knows national patterns: Ghana's standalone senior high schools
 * run two semesters (GES, from 2026/27) while its basic schools keep three terms.
 */
export function suggestCalendarStructure(
  system: z.infer<typeof educationSystemSchema>,
  type: InstitutionType,
  stages: Array<z.infer<typeof educationStageSchema>>,
): CalendarStructure {
  const seniorOnly = stages.length > 0
    && stages.every(stage => stage === "upper_secondary" || stage === "sixth_form");
  if (system === "ghana" && seniorOnly) return "semesters";
  return defaultCalendarStructure[type];
}

export const institutionStatusSchema = z.enum(["active", "inactive", "closed"]);
export type InstitutionStatus = z.infer<typeof institutionStatusSchema>;

export const campusStatusSchema = z.enum(["active", "inactive"]);
export type CampusStatus = z.infer<typeof campusStatusSchema>;

function isCurrency(value: string): boolean {
  const supported = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
  return supported
    ? supported("currency").includes(value)
    : true;
}

/** ISO 4217 currency code, for example `GHS`. */
export const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(z.string().regex(/^[A-Z]{3}$/).refine(isCurrency, { message: "Choose a valid currency." }));

/** ISO 3166-1 alpha-2 country code, for example `GH`; blank becomes `null`. */
export const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .nullish()
  .transform(value => (value || null))
  .pipe(z.string().regex(/^[A-Z]{2}$/).nullable());

const addressInput = {
  address_line1: optionalTextSchema(160),
  address_line2: optionalTextSchema(160),
  city: optionalTextSchema(80),
  region: optionalTextSchema(80),
  district: optionalTextSchema(80),
  postal_code: optionalTextSchema(20),
  country_code: countryCodeSchema,
};

const addressOutput = {
  address_line1: z.string().nullable(),
  address_line2: z.string().nullable(),
  city: z.string().nullable(),
  region: z.string().nullable(),
  district: z.string().nullable(),
  postal_code: z.string().nullable(),
  country_code: z.string().nullable(),
};

export const campusSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  name: z.string().min(1),
  code: z.string().min(1),
  is_main: z.boolean(),
  status: campusStatusSchema,
  timezone: z.string().nullable(),
  phone: z.string().nullable(),
  ...addressOutput,
  created_at: z.iso.datetime(),
});

export type Campus = z.infer<typeof campusSchema>;

export const institutionSchema = z.object({
  id: uuidV7Schema,
  name: z.string().min(1),
  code: z.string().min(1),
  type: institutionTypeSchema,
  education_system: educationSystemSchema,
  stages: z.array(educationStageSchema),
  level_term: levelTermSchema,
  group_term: groupTermSchema,
  subject_term: subjectTermSchema,
  ownership: ownershipTypeSchema.nullable(),
  gender_policy: genderPolicySchema.nullable(),
  boarding: boardingTypeSchema.nullable(),
  registration_number: z.string().nullable(),
  calendar_structure: calendarStructureSchema,
  status: institutionStatusSchema,
  timezone: z.string().min(1),
  currency: z.string().length(3),
  locale: appLocaleSchema,
  email: z.string().nullable(),
  phone: z.string().nullable(),
  website: z.string().nullable(),
  ...addressOutput,
  created_at: z.iso.datetime(),
  campuses: z.array(campusSchema),
  /** Parts of the system this school uses (`tenant/modules.ts`). */
  modules: z.array(moduleKeySchema),
  /** Parts the system owner does not allow here, so nobody can switch them on. */
  blocked_modules: z.array(moduleKeySchema),
  /** What the signed-in person may do here. Only when that differs between their schools. */
  my_permissions: z.array(permissionSchema).optional(),
});

export type Institution = z.infer<typeof institutionSchema>;

export const institutionResponseSchema = apiEnvelopeSchema(institutionSchema);
export const institutionListResponseSchema = apiEnvelopeSchema(z.array(institutionSchema));

export type InstitutionResponse = z.infer<typeof institutionResponseSchema>;
export type InstitutionListResponse = z.infer<typeof institutionListResponseSchema>;

export const institutionInputSchema = z.object({
  name: z.string().trim().min(2).max(160),
  code: catalogCodeSchema,
  type: institutionTypeSchema,
  education_system: educationSystemSchema.default("custom"),
  stages: z
    .array(educationStageSchema)
    .max(educationStageSchema.options.length)
    .default([])
    .transform(stages => educationStageSchema.options.filter(stage => stages.includes(stage))),
  level_term: levelTermSchema.default("grade"),
  group_term: groupTermSchema.default("class"),
  subject_term: subjectTermSchema.default("subject"),
  ownership: ownershipTypeSchema.nullish().transform(value => value ?? null),
  gender_policy: genderPolicySchema.nullish().transform(value => value ?? null),
  boarding: boardingTypeSchema.nullish().transform(value => value ?? null),
  /** GES / NaSIA licence, EMIS code, DfE URN or similar; free text because formats differ. */
  registration_number: optionalTextSchema(60),
  calendar_structure: calendarStructureSchema,
  status: institutionStatusSchema.default("active"),
  timezone: timeZoneSchema,
  currency: currencySchema,
  locale: appLocaleSchema,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .nullish()
    .transform(value => (value || null))
    .pipe(z.email().max(254).nullable()),
  phone: optionalTextSchema(40),
  website: z
    .string()
    .trim()
    .nullish()
    .transform(value => (value || null))
    .pipe(z.url({ protocol: /^https?$/ }).max(255).nullable()),
  ...addressInput,
});

export type InstitutionInput = z.infer<typeof institutionInputSchema>;

/**
 * Creating an institution can also create its levels and programmes in one go. The portal
 * suggests them from the education system; the admin edits names, codes and exams first.
 */
export const createInstitutionRequestSchema = institutionInputSchema.extend({
  levels: z.array(levelDraftSchema).max(60).default([]),
  programmes: z.array(programmeDraftSchema).max(40).default([]),
});

export type CreateInstitutionRequest = z.infer<typeof createInstitutionRequestSchema>;

export const institutionWithTenantInputSchema = institutionInputSchema.extend(tenantScopeSchema.shape);

export const campusInputSchema = z.object({
  name: z.string().trim().min(2).max(160),
  code: catalogCodeSchema,
  is_main: z.boolean().default(false),
  status: campusStatusSchema.default("active"),
  timezone: timeZoneSchema.nullish().transform(value => value ?? null),
  phone: optionalTextSchema(40),
  ...addressInput,
});

export type CampusInput = z.infer<typeof campusInputSchema>;

export const campusWithTenantInputSchema = campusInputSchema.extend(tenantScopeSchema.shape);

export const campusParamsSchema = z.object({
  id: uuidV7Schema,
  campus_id: uuidV7Schema,
});

export const campusResponseSchema = apiEnvelopeSchema(campusSchema);

/** Portal response for creating an institution; levels are set up by academic-service. */
export const createInstitutionResponseSchema = z.object({
  data: institutionSchema,
  /** False when levels were requested but academic-service could not create them. */
  levels_created: z.boolean(),
  programmes_created: z.boolean(),
});

export type CreateInstitutionResponse = z.infer<typeof createInstitutionResponseSchema>;

/** Browser query string that selects one institution; the portal checks it belongs to the tenant. */
export const institutionIdQuerySchema = z.object({
  institution_id: uuidV7Schema,
});
