import {
  academicYearSchema,
  classGroupSchema,
  courseSchema,
  educationLevelSchema,
  programmeSchema,
} from "@athena/contracts";
import { describe, expect, it } from "vitest";
import {
  numberToNumeric,
  numericToNumber,
  toAcademicYear,
  toClassGroup,
  toCourse,
  toEducationLevel,
  toProgramme,
} from "../src/utils/mappers";

const tenantId = "0193d1a0-0000-7000-8000-000000000001";
const institutionId = "0193d1a0-0000-7000-8000-000000000002";
const yearId = "0193d1a0-0000-7000-8000-000000000003";
const now = new Date("2026-09-01T08:00:00Z");

describe("numeric conversion", () => {
  it("reads Postgres numeric strings as numbers", () => {
    expect(numericToNumber("120.50")).toBe(120.5);
    expect(numericToNumber("0")).toBe(0);
    expect(numericToNumber(null)).toBeNull();
    expect(numericToNumber("not a number")).toBeNull();
  });

  it("writes numbers as strings", () => {
    expect(numberToNumeric(7.5)).toBe("7.5");
    expect(numberToNumeric(0)).toBe("0");
    expect(numberToNumeric(null)).toBeNull();
  });
});

describe("toAcademicYear", () => {
  it("maps a year, sorts its periods by start date and passes the contract", () => {
    const period = (id: string, sequence: number, startsOn: string, endsOn: string) => ({
      id,
      academicYearId: yearId,
      kind: "term" as const,
      name: `Term ${sequence}`,
      sequence,
      startsOn,
      endsOn,
      status: "planned" as const,
    });

    const dto = toAcademicYear({
      id: yearId,
      institutionId,
      name: "2026/27",
      startsOn: "2026-09-01",
      endsOn: "2027-07-31",
      status: "active",
      classCount: 4,
      periods: [
        period("0193d1a0-0000-7000-8000-000000000012", 2, "2027-01-05", "2027-03-31"),
        period("0193d1a0-0000-7000-8000-000000000011", 1, "2026-09-01", "2026-12-18"),
      ],
    });

    expect(academicYearSchema.parse(dto)).toEqual(dto);
    expect(dto).toMatchObject({ starts_on: "2026-09-01", ends_on: "2027-07-31", class_count: 4 });
    expect(dto.periods.map(p => p.sequence)).toEqual([1, 2]);
    expect(dto.periods[0]).toEqual({
      id: "0193d1a0-0000-7000-8000-000000000011",
      academic_year_id: yearId,
      kind: "term",
      name: "Term 1",
      sequence: 1,
      starts_on: "2026-09-01",
      ends_on: "2026-12-18",
      status: "planned",
    });
  });

  it("coerces a count that the driver returned as a string", () => {
    const dto = toAcademicYear({
      id: yearId,
      institutionId,
      name: "2026/27",
      startsOn: "2026-09-01",
      endsOn: "2027-07-31",
      status: "planned",
      classCount: "3" as unknown as number,
      periods: [],
    });
    expect(dto.class_count).toBe(3);
  });
});

describe("catalog mappers", () => {
  it("maps a level", () => {
    const dto = toEducationLevel({
      id: "0193d1a0-0000-7000-8000-000000000020",
      tenantId,
      institutionId,
      code: "B4",
      name: "Basic 4",
      sequence: 4,
      ageFrom: 9,
      ageTo: 10,
      stage: "primary",
      teachingMode: null,
      externalExam: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    expect(educationLevelSchema.parse(dto)).toEqual(dto);
    expect(dto).toMatchObject({
      age_from: 9,
      age_to: 10,
      stage: "primary",
      external_exam: null,
      is_active: true,
    });
  });

  it("maps a programme with numeric credits", () => {
    const dto = toProgramme({
      id: "0193d1a0-0000-7000-8000-000000000030",
      tenantId,
      institutionId,
      code: "BSC-CS",
      name: "BSc Computer Science",
      description: null,
      award: "BSc",
      durationPeriods: 8,
      creditsRequired: "120.00",
      status: "active",
      createdAt: now,
      updatedAt: now,
    });
    expect(programmeSchema.parse(dto)).toEqual(dto);
    expect(dto.credits_required).toBe(120);
    expect(dto.duration_periods).toBe(8);
  });

  it("maps a course without credits", () => {
    const dto = toCourse({
      id: "0193d1a0-0000-7000-8000-000000000040",
      tenantId,
      institutionId,
      code: "MATH",
      name: "Mathematics",
      description: null,
      department: "Sciences",
      credits: null,
      status: "draft",
      createdAt: now,
      updatedAt: now,
    });
    expect(courseSchema.parse(dto)).toEqual(dto);
    expect(dto.credits).toBeNull();
  });
});

describe("toClassGroup", () => {
  it("maps a class and lists the lead teacher first", () => {
    const dto = toClassGroup({
      id: "0193d1a0-0000-7000-8000-000000000050",
      tenantId,
      institutionId,
      academicYearId: yearId,
      levelId: "0193d1a0-0000-7000-8000-000000000020",
      programmeId: null,
      campusId: null,
      code: "G4-GOLD",
      name: "Grade 4 Gold",
      capacity: 30,
      room: "B12",
      status: "active",
      createdAt: now,
      updatedAt: now,
      teachers: [
        { userId: "0193d1a0-0000-7000-8000-000000000061", role: "assistant" },
        { userId: "0193d1a0-0000-7000-8000-000000000060", role: "lead" },
      ],
      subjectTeachers: [
        { userId: "0193d1a0-0000-7000-8000-000000000062", courseId: "0193d1a0-0000-7000-8000-000000000070" },
      ],
      level: null,
    });
    expect(classGroupSchema.parse(dto)).toEqual(dto);
    expect(dto.teachers).toEqual([
      { user_id: "0193d1a0-0000-7000-8000-000000000060", role: "lead" },
      { user_id: "0193d1a0-0000-7000-8000-000000000061", role: "assistant" },
    ]);
    expect(dto).toMatchObject({
      academic_year_id: yearId,
      programme_id: null,
      capacity: 30,
      room: "B12",
    });
  });
});
