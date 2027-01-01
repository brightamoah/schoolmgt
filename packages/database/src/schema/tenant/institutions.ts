import { sql } from "drizzle-orm";
import { check, index, uniqueIndex } from "drizzle-orm/pg-core";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { localeEnum, moduleEnum, tenants, tenantSchema } from "./tenants";

/** What kind of school this is; drives defaults (levels, calendar, terminology), never hard rules. */
export const institutionTypeEnum = tenantSchema.enum("institution_type", [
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

/** How the academic year is divided. Used to generate periods for a new academic year. */
export const calendarStructureEnum = tenantSchema.enum("calendar_structure", [
  "terms",
  "semesters",
  "trimesters",
  "quarters",
  "blocks",
  "rolling",
  "year_round",
]);

/** Which national or international system the school follows; drives level suggestions. */
export const educationSystemEnum = tenantSchema.enum("education_system", [
  "ghana",
  "nigeria",
  "british",
  "american",
  "ib",
  "francophone",
  "custom",
]);

/** Generic stage keys (creche … tertiary); each system names them its own way. */
export const educationStageEnum = tenantSchema.enum("education_stage", [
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

/** What the school calls a level: Class 3, Grade 3, Form 2, Year 9, Level 200. */
export const levelTermEnum = tenantSchema.enum("level_term", [
  "class",
  "grade",
  "form",
  "year",
  "level",
  "stage",
  "age_group",
]);

/** What the school calls a teaching group: class 3A, stream B, JSS 1 Gold arm, Year 7 form. */
export const groupTermEnum = tenantSchema.enum("group_term", [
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

export const subjectTermEnum = tenantSchema.enum("subject_term", [
  "subject",
  "course",
  "learning_area",
  "unit",
  "module",
]);

export const ownershipTypeEnum = tenantSchema.enum("ownership_type", [
  "public",
  "private",
  "mission",
  "community",
  "international",
]);

export const genderPolicyEnum = tenantSchema.enum("gender_policy", ["mixed", "boys", "girls"]);

export const boardingTypeEnum = tenantSchema.enum("boarding_type", ["day", "boarding", "day_and_boarding"]);

export const institutionStatusEnum = tenantSchema.enum("institution_status", [
  "active",
  "inactive",
  "closed",
]);

export const campusStatusEnum = tenantSchema.enum("campus_status", ["active", "inactive"]);

export const institutions = tenantSchema.table(
  "institutions",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t
      .uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: t.text().notNull(),
    /** Short, tenant-unique code such as `AKM-PRI`; used in exports and student numbers. */
    code: t.text().notNull(),
    type: institutionTypeEnum().notNull(),
    educationSystem: educationSystemEnum().notNull().default("custom"),
    /** Stages the school runs, in teaching order (for example creche → JHS). */
    stages: educationStageEnum().array().notNull().default(sql`'{}'`),
    levelTerm: levelTermEnum().notNull().default("grade"),
    groupTerm: groupTermEnum().notNull().default("class"),
    subjectTerm: subjectTermEnum().notNull().default("subject"),
    ownership: ownershipTypeEnum(),
    genderPolicy: genderPolicyEnum(),
    boarding: boardingTypeEnum(),
    /** GES / NaSIA licence, EMIS code, DfE URN or similar. */
    registrationNumber: t.text(),
    calendarStructure: calendarStructureEnum().notNull(),
    status: institutionStatusEnum().notNull().default("active"),
    timezone: t.text().notNull(),
    /** ISO 4217 code, for example `GHS`. */
    currency: t.text().notNull(),
    locale: localeEnum().notNull().default("en"),
    email: t.text(),
    phone: t.text(),
    website: t.text(),
    addressLine1: t.text(),
    addressLine2: t.text(),
    city: t.text(),
    region: t.text(),
    /** Metropolitan, municipal or district assembly (Ghana), LGA (Nigeria), county… */
    district: t.text(),
    postalCode: t.text(),
    /** ISO 3166-1 alpha-2, for example `GH`. */
    countryCode: t.text(),
    /** What this school switched off. Its records stay. */
    disabledModules: moduleEnum().array().notNull().default(sql`'{}'`),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("tenant_institutions_tenant_code_unique").on(table.tenantId, table.code),
    index("tenant_institutions_tenant_status_idx").on(table.tenantId, table.status),
    check("tenant_institutions_currency_check", sql`${table.currency} ~ '^[A-Z]{3}$'`),
    check(
      "tenant_institutions_country_check",
      sql`${table.countryCode} is null or ${table.countryCode} ~ '^[A-Z]{2}$'`,
    ),
    tenantIsolationPolicy(table.tenantId),
  ],
);

export const campuses = tenantSchema.table(
  "campuses",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t
      .uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    name: t.text().notNull(),
    code: t.text().notNull(),
    isMain: t.boolean().notNull().default(false),
    status: campusStatusEnum().notNull().default("active"),
    /** Overrides the institution time zone when the campus is elsewhere. */
    timezone: t.text(),
    phone: t.text(),
    addressLine1: t.text(),
    addressLine2: t.text(),
    city: t.text(),
    region: t.text(),
    /** Metropolitan, municipal or district assembly (Ghana), LGA (Nigeria), county… */
    district: t.text(),
    postalCode: t.text(),
    countryCode: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("tenant_campuses_institution_code_unique").on(
      table.tenantId,
      table.institutionId,
      table.code,
    ),
    // At most one main campus per institution.
    uniqueIndex("tenant_campuses_main_unique")
      .on(table.institutionId)
      .where(sql`${table.isMain}`),
    check(
      "tenant_campuses_country_check",
      sql`${table.countryCode} is null or ${table.countryCode} ~ '^[A-Z]{2}$'`,
    ),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export type Institution = typeof institutions.$inferSelect;
export type Campus = typeof campuses.$inferSelect;
