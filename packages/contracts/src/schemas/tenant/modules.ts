import type { EducationStage } from "../academic/systems";
import type { InstitutionType } from "./institutions";
import { z } from "zod";
import { apiEnvelopeSchema, tenantScopeSchema, uuidV7Schema } from "../common";

/**
 * Parts of the system a school switches on or off. Schools, people, roles, academics, learners and the calendar
 * are always there. A new module is added here, to the database enum and to the two path lists below.
 */
export const moduleKeySchema = z.enum([
  "admissions",
  "attendance",
  "timetable",
  "assessment",
  "fees",
  "announcements",
  "requests",
]);
export type ModuleKey = z.infer<typeof moduleKeySchema>;

const moduleListSchema = z.array(moduleKeySchema)
  .max(moduleKeySchema.options.length)
  .transform(keys => moduleKeySchema.options.filter(key => keys.includes(key)));

type SchoolModules = { modules?: readonly ModuleKey[] | undefined };

/** A school kept on a device by an older version has no list; then nothing is switched off. */
export function hasModule(school: SchoolModules | null | undefined, key: ModuleKey): boolean {
  return school?.modules?.includes(key) ?? true;
}

/** What is on, from what the school switched off and what the system owner does not allow. */
export function activeModules(disabled: readonly ModuleKey[], blocked: readonly ModuleKey[]): ModuleKey[] {
  return moduleKeySchema.options.filter(key => !disabled.includes(key) && !blocked.includes(key));
}

/** What a new school of this kind starts without. Only a suggestion: the school can switch it on. */
export function modulesOffAtStart(type: InstitutionType, stages: readonly EducationStage[]): ModuleKey[] {
  const early: readonly EducationStage[] = ["creche", "nursery", "kindergarten"];
  if (type === "early_years" || (stages.length > 0 && stages.every(stage => early.includes(stage)))) {
    return ["timetable", "assessment"];
  }
  return type === "university" || type === "college"
    ? ["attendance"]
    : [];
}

/** Which module answers a portal address. Checked from top to bottom. */
const API_MODULES: readonly [RegExp, ModuleKey][] = [
  [/^\/api\/(?:applications|admissions)(?:\/|$)/, "admissions"],
  [/^\/api\/attendance\//, "attendance"],
  [/^\/api\/learners\/[^/]+\/attendance$/, "attendance"],
  [/^\/api\/family\/learners\/[^/]+\/absences(?:\/|$)/, "attendance"],
  [/^\/api\/schedule\/(?:timetable(?:\/|$)|day$)/, "timetable"],
  [/^\/api\/assessment\//, "assessment"],
  [/^\/api\/learners\/[^/]+\/report$/, "assessment"],
  [/^\/api\/fees\//, "fees"],
  [/^\/api\/family\/learners\/[^/]+\/invoices$/, "fees"],
  [/^\/api\/announcements(?:\/|$)/, "announcements"],
  [/^\/api\/requests(?:\/|$)/, "requests"],
];
export function moduleOfApi(pathname: string): ModuleKey | null {
  return API_MODULES.find(([pattern]) => pattern.test(pathname))?.[1] ?? null;
}

/** Which module a page belongs to, by its address without the language. */
const PAGE_MODULES: readonly [RegExp, ModuleKey][] = [
  [/^\/applications(?:\/|$)/, "admissions"],
  [/^\/(?:settings\/)?attendance(?:\/|$)/, "attendance"],
  [/^\/schedule\/(?:timetable|day)$/, "timetable"],
  [/^\/(?:settings\/)?assessment(?:\/|$)/, "assessment"],
  [/^\/(?:fees|settings\/invoices)(?:\/|$)/, "fees"],
  [/^\/announcements(?:\/|$)/, "announcements"],
  [/^\/(?:settings\/)?requests(?:\/|$)/, "requests"],
];
export function moduleOfPage(path: string): ModuleKey | null {
  return PAGE_MODULES.find(([pattern]) => pattern.test(path))?.[1] ?? null;
}

/** The modules that are on; every other one is switched off. */
export const setSchoolModulesRequestSchema = z.object({ modules: moduleListSchema });
export type SetSchoolModulesRequest = z.infer<typeof setSchoolModulesRequestSchema>;
export const setSchoolModulesWithTenantRequestSchema = setSchoolModulesRequestSchema.extend(tenantScopeSchema.shape);

/** In the owner console: what the schools of a customer may use. */
export const allowedModulesRequestSchema = z.object({ allowed: moduleListSchema });
export const allowedModulesWithSessionRequestSchema = allowedModulesRequestSchema.extend({ session_id: uuidV7Schema });
export const moduleListResponseSchema = apiEnvelopeSchema(z.array(moduleKeySchema));
