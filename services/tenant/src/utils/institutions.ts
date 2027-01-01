import type {
  Campus as CampusDto,
  CampusInput,
  Institution as InstitutionDto,
  InstitutionInput,
  ModuleKey,
} from "@athena/contracts";

import type { Campus, Institution } from "@athena/database";
import type { CampusValues, InstitutionValues } from "../queries/tenant/institutions";
import { activeModules, campusSchema, institutionSchema, modulesOffAtStart } from "@athena/contracts";
import { HTTPError } from "nitro";
import { isUniqueViolation, uniqueViolationConstraint } from "./uniqueViolation";

/** Every institution starts with this campus so classes always have somewhere to live. */
export const MAIN_CAMPUS_DEFAULTS = {
  name: "Main campus",
  code: "MAIN",
  isMain: true,
  status: "active",
  timezone: null,
  phone: null,
  addressLine1: null,
  addressLine2: null,
  city: null,
  region: null,
  district: null,
  postalCode: null,
  countryCode: null,
} as const satisfies CampusValues;

/** Unique indexes whose violation means "this code is already used". */
const CODE_CONSTRAINTS = new Set([
  "tenant_institutions_tenant_code_unique",
  "tenant_campuses_institution_code_unique",
]);

export function toCampusDto(campus: Campus): CampusDto {
  return campusSchema.parse({
    id: campus.id,
    institution_id: campus.institutionId,
    name: campus.name,
    code: campus.code,
    is_main: campus.isMain,
    status: campus.status,
    timezone: campus.timezone,
    phone: campus.phone,
    address_line1: campus.addressLine1,
    address_line2: campus.addressLine2,
    city: campus.city,
    region: campus.region,
    district: campus.district,
    postal_code: campus.postalCode,
    country_code: campus.countryCode,
    created_at: campus.createdAt.toISOString(),
  });
}

type InstitutionRow = Institution & { campuses: Campus[]; tenant: { blockedModules: ModuleKey[] } | null };

export function toInstitutionDto(institution: InstitutionRow): InstitutionDto {
  const blocked = institution.tenant?.blockedModules ?? [];
  return institutionSchema.parse({
    id: institution.id,
    name: institution.name,
    code: institution.code,
    type: institution.type,
    education_system: institution.educationSystem,
    stages: institution.stages,
    level_term: institution.levelTerm,
    group_term: institution.groupTerm,
    subject_term: institution.subjectTerm,
    ownership: institution.ownership,
    gender_policy: institution.genderPolicy,
    boarding: institution.boarding,
    registration_number: institution.registrationNumber,
    calendar_structure: institution.calendarStructure,
    status: institution.status,
    timezone: institution.timezone,
    currency: institution.currency,
    locale: institution.locale,
    email: institution.email,
    phone: institution.phone,
    website: institution.website,
    address_line1: institution.addressLine1,
    address_line2: institution.addressLine2,
    city: institution.city,
    region: institution.region,
    district: institution.district,
    postal_code: institution.postalCode,
    country_code: institution.countryCode,
    created_at: institution.createdAt.toISOString(),
    campuses: institution.campuses.map(toCampusDto),
    modules: activeModules(institution.disabledModules, blocked),
    blocked_modules: blocked,
  });
}

export function toInstitutionValues(input: InstitutionInput): InstitutionValues {
  return {
    name: input.name,
    code: input.code,
    type: input.type,
    educationSystem: input.education_system,
    stages: input.stages,
    levelTerm: input.level_term,
    groupTerm: input.group_term,
    subjectTerm: input.subject_term,
    ownership: input.ownership,
    genderPolicy: input.gender_policy,
    boarding: input.boarding,
    registrationNumber: input.registration_number,
    calendarStructure: input.calendar_structure,
    status: input.status,
    timezone: input.timezone,
    currency: input.currency,
    locale: input.locale,
    email: input.email,
    phone: input.phone,
    website: input.website,
    addressLine1: input.address_line1,
    addressLine2: input.address_line2,
    city: input.city,
    region: input.region,
    district: input.district,
    postalCode: input.postal_code,
    countryCode: input.country_code,
  };
}

/** A new school starts with what schools of its kind use. */
export function startingModules(input: Pick<InstitutionInput, "type" | "stages">): Pick<InstitutionValues, "disabledModules"> {
  return {
    disabledModules: modulesOffAtStart(input.type, input.stages),
  };
}

export function moduleNotAllowed() {
  return new HTTPError({
    status: 409,
    statusText: "MODULE_NOT_ALLOWED",
    message: "The system owner does not allow this here.",
  });
}

export function toCampusValues(input: CampusInput): CampusValues {
  return {
    name: input.name,
    code: input.code,
    isMain: input.is_main,
    status: input.status,
    timezone: input.timezone,
    phone: input.phone,
    addressLine1: input.address_line1,
    addressLine2: input.address_line2,
    city: input.city,
    region: input.region,
    district: input.district,
    postalCode: input.postal_code,
    countryCode: input.country_code,
  };
}

export type CampusRuleViolation = "MAIN_CAMPUS_INACTIVE" | "MAIN_CAMPUS_REQUIRED";

/**
 * Main-campus rules for a create (`current` is `null`) or an update:
 * a main campus must stay active, and the main flag cannot be removed from the main campus
 * (mark another campus as main instead, which moves the flag).
 */
export function checkCampusChange(
  current: { isMain: boolean } | null,
  next: { isMain: boolean; status: string },
): CampusRuleViolation | null {
  if (next.isMain && next.status !== "active") return "MAIN_CAMPUS_INACTIVE";
  if (current?.isMain && !next.isMain) return "MAIN_CAMPUS_REQUIRED";
  return null;
}

/** True when the update would leave the tenant with no active institution. */
export function wouldDeactivateLastInstitution(
  currentStatus: string,
  nextStatus: string,
  otherActiveCount: number,
): boolean {
  return currentStatus === "active" && nextStatus !== "active" && otherActiveCount === 0;
}

export function institutionNotFound() {
  return new HTTPError({
    status: 404,
    statusText: "INSTITUTION_NOT_FOUND",
    message: "This institution does not exist.",
  });
}

export function campusNotFound() {
  return new HTTPError({
    status: 404,
    statusText: "CAMPUS_NOT_FOUND",
    message: "This campus does not exist.",
  });
}

export function lastActiveInstitution() {
  return new HTTPError({
    status: 409,
    statusText: "LAST_ACTIVE_INSTITUTION",
    message: "At least one institution must stay active.",
  });
}

const campusRuleMessages: Record<CampusRuleViolation, string> = {
  MAIN_CAMPUS_INACTIVE: "The main campus must stay active. Make another campus main first.",
  MAIN_CAMPUS_REQUIRED: "Every institution needs a main campus. Mark another campus as main instead.",
};

export function campusRuleError(code: CampusRuleViolation) {
  return new HTTPError({ status: 409, statusText: code, message: campusRuleMessages[code] });
}

/**
 * Turns a duplicate-code unique violation into 409 `CODE_TAKEN`; anything else is rethrown.
 * When the driver omits the constraint name, any unique violation is treated as a duplicate code.
 */
export function mapCodeConflict(error: unknown): never {
  if (isUniqueViolation(error)) {
    const constraint = uniqueViolationConstraint(error);
    if (constraint === null || CODE_CONSTRAINTS.has(constraint)) {
      throw new HTTPError({
        status: 409,
        statusText: "CODE_TAKEN",
        message: "This code is already in use. Choose a different code.",
      });
    }
  }
  throw error;
}
