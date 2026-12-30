import type { AttendancePack } from "../src";
import { describe, expect, it } from "vitest";
import { attendancePackSchema, dayFromPack, registerFromPack, saveRegisterRequestSchema } from "../src";

const id = (n: number) => `0190f2b4-7c1a-7d3e-8f00-${String(n).padStart(12, "0")}`;
function learner(n: number, enrolled_on: string, left_on: string | null = null) {
  return {
    learner_id: id(n),
    admission_number: String(n),
    first_name: "Ama",
    middle_name: null,
    last_name: String(n),
    preferred_name: null,
    sex: null,
    learner_status: "active" as const,
    enrolled_on,
    left_on,
  };
}

const pack: AttendancePack = attendancePackSchema.parse({
  institution_id: id(90),
  sessions: ["morning", "afternoon"],
  edit_window_days: 1,
  can_manage: false,
  year: {
    id: id(91),
    name: "2026/2027",
    status: "active",
  },
  days: [
    "2027-01-08",
    "2027-01-09",
    "2027-01-11",
    "2027-01-12",
  ].map(date => ({
    date,
    closure: date === "2027-01-09"
      ? "weekend"
      : null,
    period: null,
  })),
  classes: [
    {
      class_group_id: id(50),
      name: "Basic 4 Gold",
      code: "B4G",
      level_name: "Basic 4",
      learners: [
        learner(1, "2026-09-01"),
        learner(2, "2026-09-01", "2027-01-11"),
        learner(3, "2027-01-12"),
      ],
    },
  ],
  registers: [
    {
      class_group_id: id(50),
      date: "2027-01-11",
      session: "morning",
      register_id: id(70),
      status: "submitted",
      version: 2,
      taken_by: id(99),
      submitted_by: id(99),
      submitted_at: "2027-01-11T08:00:00Z",
      updated_at: "2027-01-11T08:00:00Z",
      marks: [
        {
          learner_id: id(1),
          status: "late",
          reason: null,
          minutes_late: 5,
          note: null,
        },
      ],
    },
  ],
  absences: [
    {
      learner_id: id(3),
      reason: "illness",
      starts_on: "2027-01-12",
      ends_on: "2027-01-13",
    },
  ],
});
function key(date: string, session: "morning" | "afternoon" | "daily" = "morning") {
  return {
    class_group_id: id(50),
    date,
    session,
  };
}

describe("registerFromPack", () => {
  it("shows a register that was taken, with its marks and version", () => {
    expect(registerFromPack(pack, key("2027-01-11"), "2027-01-11")).toMatchObject({
      version: 2,
      status: "submitted",
      editable: true,
      learners: [
        {
          learner_id: id(1),
          mark: { status: "late", minutes_late: 5 },
        },
      ],
    });
  });

  it("starts an empty register with the learners of that day and their approved absences", () => {
    const register = registerFromPack(pack, key("2027-01-12"), "2027-01-12")!;
    expect(register).toMatchObject({ version: 0, status: null, editable: true });
    expect(register.learners.map(item => [item.learner_id, item.mark, item.approved_absence])).toEqual([
      [
        id(1),
        null,
        null,
      ],
      [
        id(3),
        null,
        "illness",
      ],
    ]);
  });

  it("locks days the server would refuse", () => {
    const reason = (date: string, today: string) => registerFromPack(pack, key(date), today)?.locked_reason;
    expect(reason("2027-01-12", "2027-01-11")).toBe("future");
    expect(reason("2027-01-09", "2027-01-11")).toBe("weekend");
    expect(reason("2027-01-08", "2027-01-11")).toBe("outside_window");
  });

  it("knows nothing about other classes, days or sessions", () => {
    expect(registerFromPack(pack, {
      ...key("2027-01-11"),
      class_group_id: id(51),
    }, "2027-01-11")).toBeNull();
    expect(registerFromPack(pack, key("2027-02-01"), "2027-01-11")).toBeNull();
    expect(registerFromPack(pack, key("2027-01-11", "daily"), "2027-01-11")).toBeNull();
  });
});

describe("dayFromPack", () => {
  it("lists every register of the day with its counts", () => {
    const day = dayFromPack(pack, "2027-01-11", "2027-01-11")!;
    expect(day).toMatchObject({ school_day: true, editable: true });
    expect(day.classes[0]!.registers).toMatchObject([
      {
        session: "morning",
        status: "submitted",
        expected: 1,
        marked: 1,
        late: 1,
      },
      {
        session: "afternoon",
        status: null,
        expected: 1,
        marked: 0,
      },
    ]);
  });
});

describe("a register sent by a device", () => {
  const input = {
    institution_id: id(90),
    class_group_id: id(50),
    date: "2027-01-11",
    version: 0,
    marks: [],
  };

  it("carries the change's own ID, person and time, and still works without", () => {
    const change = {
      id: id(1),
      made_by: id(99),
      made_at: "2027-01-11T08:00:00Z",
    };
    expect(saveRegisterRequestSchema.parse({ ...input, change }).change).toEqual(change);
    expect(saveRegisterRequestSchema.parse(input).change).toBeUndefined();
    expect(saveRegisterRequestSchema.safeParse({
      ...input,
      change: { ...change, id: "1" },
    }).success).toBe(false);
  });
});
