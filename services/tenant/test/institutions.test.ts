import type { Campus, Institution } from "@athena/database";
import { campusInputSchema, institutionInputSchema } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import {
  checkCampusChange,
  MAIN_CAMPUS_DEFAULTS,
  mapCodeConflict,
  toCampusDto,
  toCampusValues,
  toInstitutionDto,
  toInstitutionValues,
  wouldDeactivateLastInstitution,
} from "../src/utils/institutions";
import { isUniqueViolation, uniqueViolationConstraint } from "../src/utils/uniqueViolation";

const tenantId = "019400a0-0000-7000-8000-000000000001";
const institutionId = "019400a0-0000-7000-8000-000000000002";
const campusId = "019400a0-0000-7000-8000-000000000003";
const createdAt = new Date("2026-09-01T08:00:00.000Z");

const campusRow: Campus = {
  id: campusId,
  tenantId,
  institutionId,
  name: "Main campus",
  code: "MAIN",
  isMain: true,
  status: "active",
  timezone: null,
  phone: null,
  addressLine1: null,
  addressLine2: null,
  city: "Kumasi",
  region: null,
  district: null,
  postalCode: null,
  countryCode: "GH",
  createdAt,
  updatedAt: createdAt,
};

const institutionRow: Institution = {
  id: institutionId,
  tenantId,
  name: "Akoma Learning Centre",
  code: "AKM-PRI",
  type: "basic",
  educationSystem: "ghana",
  stages: [
    "creche",
    "nursery",
    "kindergarten",
    "primary",
    "lower_secondary",
  ],
  levelTerm: "class",
  groupTerm: "stream",
  subjectTerm: "subject",
  ownership: "private",
  genderPolicy: "mixed",
  boarding: "day",
  registrationNumber: "GES/ASH/0421",
  calendarStructure: "terms",
  status: "active",
  timezone: "Africa/Accra",
  currency: "GHS",
  locale: "en",
  email: "admin@akoma.localhost",
  phone: null,
  website: null,
  addressLine1: null,
  addressLine2: null,
  city: "Kumasi",
  region: "Ashanti",
  district: "Kumasi Metropolitan",
  postalCode: null,
  countryCode: "GH",
  disabledModules: ["timetable"],
  createdAt,
  updatedAt: createdAt,
};

describe("toCampusDto", () => {
  it("maps camelCase columns to the snake_case contract", () => {
    expect(toCampusDto(campusRow)).toEqual({
      id: campusId,
      institution_id: institutionId,
      name: "Main campus",
      code: "MAIN",
      is_main: true,
      status: "active",
      timezone: null,
      phone: null,
      address_line1: null,
      address_line2: null,
      city: "Kumasi",
      region: null,
      district: null,
      postal_code: null,
      country_code: "GH",
      created_at: "2026-09-01T08:00:00.000Z",
    });
  });

  it("does not leak tenant_id", () => {
    expect(toCampusDto(campusRow)).not.toHaveProperty("tenant_id");
  });
});

describe("toInstitutionDto", () => {
  it("maps the institution with its campuses", () => {
    const dto = toInstitutionDto({
      ...institutionRow,
      tenant: {
        blockedModules: ["fees"],
      },
      campuses: [campusRow],
    });
    expect(dto).toMatchObject({
      id: institutionId,
      code: "AKM-PRI",
      education_system: "ghana",
      stages: [
        "creche",
        "nursery",
        "kindergarten",
        "primary",
        "lower_secondary",
      ],
      level_term: "class",
      group_term: "stream",
      district: "Kumasi Metropolitan",
      calendar_structure: "terms",
      currency: "GHS",
      email: "admin@akoma.localhost",
      created_at: "2026-09-01T08:00:00.000Z",
    });
    expect(dto.modules).toEqual([
      "admissions",
      "attendance",
      "assessment",
      "announcements",
      "requests",
    ]);
    expect(dto.blocked_modules).toEqual(["fees"]);
    expect(dto.campuses).toHaveLength(1);
    expect(dto.campuses[0]?.is_main).toBe(true);
    expect(dto).not.toHaveProperty("tenant_id");
  });
});

describe("input mapping", () => {
  it("maps institution input to column values", () => {
    const input = institutionInputSchema.parse({
      name: "Akoma Learning Centre",
      code: "akm-pri",
      type: "primary",
      calendar_structure: "terms",
      timezone: "Africa/Accra",
      currency: "ghs",
      locale: "en",
      email: "",
      country_code: "gh",
    });

    expect(toInstitutionValues(input)).toEqual({
      name: "Akoma Learning Centre",
      code: "AKM-PRI",
      type: "primary",
      educationSystem: "custom",
      stages: [],
      levelTerm: "grade",
      groupTerm: "class",
      subjectTerm: "subject",
      ownership: null,
      genderPolicy: null,
      boarding: null,
      registrationNumber: null,
      calendarStructure: "terms",
      status: "active",
      timezone: "Africa/Accra",
      currency: "GHS",
      locale: "en",
      email: null,
      phone: null,
      website: null,
      addressLine1: null,
      addressLine2: null,
      city: null,
      region: null,
      district: null,
      postalCode: null,
      countryCode: "GH",
    });
  });

  it("orders stages and keeps Ghanaian school details", () => {
    const input = institutionInputSchema.parse({
      name: "Akoma Learning Centre",
      code: "akm",
      type: "basic",
      education_system: "ghana",
      stages: ["lower_secondary", "creche", "primary"],
      ownership: "mission",
      boarding: "day_and_boarding",
      registration_number: " GES/ASH/0421 ",
      calendar_structure: "terms",
      timezone: "Africa/Accra",
      currency: "GHS",
      locale: "en",
    });
    expect(toInstitutionValues(input)).toMatchObject({
      stages: ["creche", "primary", "lower_secondary"],
      ownership: "mission",
      boarding: "day_and_boarding",
      registrationNumber: "GES/ASH/0421",
    });
  });

  it("maps campus input to column values", () => {
    const input = campusInputSchema.parse({ name: "North campus", code: "north" });
    expect(toCampusValues(input)).toMatchObject({
      name: "North campus",
      code: "NORTH",
      isMain: false,
      status: "active",
      timezone: null,
    });
  });

  it("creates an active main campus by default", () => {
    expect(MAIN_CAMPUS_DEFAULTS).toMatchObject({ code: "MAIN", isMain: true, status: "active" });
  });
});

describe("checkCampusChange", () => {
  it("allows an active main campus", () => {
    expect(checkCampusChange(null, { isMain: true, status: "active" })).toBeNull();
  });

  it("rejects an inactive main campus", () => {
    expect(checkCampusChange(null, { isMain: true, status: "inactive" })).toBe("MAIN_CAMPUS_INACTIVE");
    expect(checkCampusChange({ isMain: true }, { isMain: true, status: "inactive" })).toBe(
      "MAIN_CAMPUS_INACTIVE",
    );
  });

  it("rejects removing the main flag from the main campus", () => {
    expect(checkCampusChange({ isMain: true }, { isMain: false, status: "active" })).toBe(
      "MAIN_CAMPUS_REQUIRED",
    );
  });

  it("allows deactivating a campus that is not main", () => {
    expect(checkCampusChange({ isMain: false }, { isMain: false, status: "inactive" })).toBeNull();
  });
});

describe("wouldDeactivateLastInstitution", () => {
  it("blocks deactivating the only active institution", () => {
    expect(wouldDeactivateLastInstitution("active", "inactive", 0)).toBe(true);
    expect(wouldDeactivateLastInstitution("active", "closed", 0)).toBe(true);
  });

  it("allows it when another institution is active", () => {
    expect(wouldDeactivateLastInstitution("active", "closed", 1)).toBe(false);
  });

  it("ignores updates that keep or restore the active status", () => {
    expect(wouldDeactivateLastInstitution("active", "active", 0)).toBe(false);
    expect(wouldDeactivateLastInstitution("inactive", "closed", 0)).toBe(false);
  });
});

describe("unique violations", () => {
  const driverError = Object.assign(new Error("duplicate key"), {
    code: "23505",
    constraint_name: "tenant_institutions_tenant_code_unique",
  });
  const wrapped = new Error("Failed query", { cause: driverError });

  it("detects a violation in the cause chain", () => {
    expect(isUniqueViolation(driverError)).toBe(true);
    expect(isUniqueViolation(wrapped)).toBe(true);
    expect(uniqueViolationConstraint(wrapped)).toBe("tenant_institutions_tenant_code_unique");
  });

  it("ignores other errors", () => {
    expect(isUniqueViolation(new Error("boom"))).toBe(false);
    expect(isUniqueViolation(Object.assign(new Error("fk"), { code: "23503" }))).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
  });

  it("maps duplicate codes to CODE_TAKEN", () => {
    expect(() => mapCodeConflict(wrapped)).toThrowError(
      expect.objectContaining({ status: 409, statusText: "CODE_TAKEN" }),
    );
  });

  it("rethrows other unique violations and other errors unchanged", () => {
    const mainClash = Object.assign(new Error("duplicate key"), {
      code: "23505",
      constraint_name: "tenant_campuses_main_unique",
    });
    expect(() => mapCodeConflict(mainClash)).toThrow(mainClash);
    const other = new Error("boom");
    expect(() => mapCodeConflict(other)).toThrow(other);
  });
});
