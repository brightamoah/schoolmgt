import type { DbClient } from "@athena/database";
import { classReportQuerySchema, classReportSchema } from "@athena/contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as registers from "../src/queries/attendance/registers";
import { loadClassReport } from "../src/utils/attendance";

vi.mock("../src/queries/attendance/registers");
vi.mock("../src/queries/attendance/settings", () => ({
  findAttendanceSettings: async () => null,
}));

const id = (n: number) => `01a29aed-32c6-7894-b461-0a320fd026${String(n).padStart(2, "0")}`;
const db = {} as DbClient;
const [TENANT, SCHOOL, YEAR, GOLD, BLUE, TEACHER, AMA, KOFI] = [1, 2, 3, 4, 5, 6, 7, 8].map(id) as [string, string, string, string, string, string, string, string];
const range = { from: "2026-09-01", to: "2026-12-18" };
const leader = {
  userId: id(9),
  scope: "all" as const,
  canManage: true,
};
const teacher = { userId: TEACHER, scope: "assigned" as const, canManage: false };

function learner(learnerId: string, classGroupId: string, firstName: string) {
  return {
    learnerId,
    classGroupId,
    learner: {
      id: learnerId,
      admissionNumber: firstName,
      firstName,
      lastName: "Mensah",
      preferredName: null,
      sex: null,
    },
  };
}

beforeEach(() => {
  const classes = [
    {
      id: GOLD,
      name: "Gold",
      institutionId: SCHOOL,
      teachers: [
        { userId: TEACHER },
      ],
    },
    {
      id: BLUE,
      name: "Blue",
      institutionId: SCHOOL,
      teachers: [],
    },
  ];
  vi.mocked(registers.listRegisterClasses).mockResolvedValue(classes as never);
  vi.mocked(registers.findRegisterClass).mockImplementation(async (_db, _tenant, key) => classes.find(item => item.id === key) as never ?? null);
  vi.mocked(registers.listLearnersInClasses).mockImplementation(async (_db, _tenant, ids) =>
    [
      learner(AMA, BLUE, "Ama"),
      learner(KOFI, GOLD, "Kofi"),
    ].filter(row => ids.includes(row.classGroupId)) as never);
  vi.mocked(registers.countSubmittedRegisters).mockResolvedValue(new Map([
    [GOLD, 4],
    [BLUE, 2],
  ]));
  // Ama moved from Gold to Blue: her marks count in both classes, and together for herself.
  vi.mocked(registers.countClassMarks).mockImplementation(async (_db, _tenant, ids) => ([
    {
      classGroupId: GOLD,
      learnerId: AMA,
      status: "present",
      marks: 3,
    },
    {
      classGroupId: BLUE,
      learnerId: AMA,
      status: "absent",
      marks: 1,
    },
    {
      classGroupId: GOLD,
      learnerId: KOFI,
      status: "present",
      marks: 4,
    },
  ] as const).filter(row => ids.includes(row.classGroupId)));
});

describe("attendance report", () => {
  it("adds up every class of the year", async () => {
    const report = classReportSchema.parse(await loadClassReport(db, TENANT, { institutionId: SCHOOL, academicYearId: YEAR }, range, leader));
    expect(report.class_group_id).toBeNull();
    expect(report.registers).toBe(6);
    expect(report.totals.rate).toBe(87.5);
    expect(report.classes.map(item => [item.name, item.registers, item.totals.rate])).toEqual([
      ["Gold", 4, 100],
      ["Blue", 2, 0],
    ]);
    expect(report.learners.map(item => [item.first_name, item.class_name, item.totals.rate])).toEqual([
      ["Ama", "Blue", 75],
      ["Kofi", "Gold", 100],
    ]);
  });

  it("gives a class teacher only their own classes", async () => {
    const report = await loadClassReport(db, TENANT, { institutionId: SCHOOL, academicYearId: YEAR }, range, teacher);
    expect(report.classes.map(item => item.name)).toEqual(["Gold"]);
    expect(report.learners.map(item => item.first_name)).toEqual(["Kofi"]);
    await expect(loadClassReport(db, TENANT, { institutionId: SCHOOL, classGroupId: BLUE }, range, teacher))
      .rejects
      .toMatchObject({ status: 403 });
  });

  it("needs either a class or a year", () => {
    const base = { institution_id: SCHOOL, ...range };
    expect(classReportQuerySchema.safeParse(base).success).toBe(false);
    expect(classReportQuerySchema.safeParse({ ...base, class_group_id: GOLD, academic_year_id: YEAR }).success).toBe(false);
    expect(classReportQuerySchema.safeParse({ ...base, academic_year_id: YEAR }).success).toBe(true);
  });
});
