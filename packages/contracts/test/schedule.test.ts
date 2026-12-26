import { describe, expect, it } from "vitest";
import {
  activityInputSchema,
  activityOccurrences,
  auditActionKey,
  createsCycle,
  isoWeekday,
  signInCodeSchema,
  slotProblems,
  weekStart,
} from "../src";

describe("school day", () => {
  it("finds overlapping and backwards slots", () => {
    expect(slotProblems([
      { starts_at: "08:00", ends_at: "08:40" },
      { starts_at: "08:40", ends_at: "09:20" },
      { starts_at: "09:10", ends_at: "09:50" },
      { starts_at: "11:00", ends_at: "10:00" },
    ])).toEqual([
      { index: 2, reason: "overlap" },
      { index: 3, reason: "order" },
    ]);
  });

  it("starts weeks on Monday", () => {
    expect(isoWeekday("2026-12-27")).toBe(7);
    expect(weekStart("2026-12-27")).toBe("2026-12-21");
    expect(weekStart("2026-12-21")).toBe("2026-12-21");
  });
});

describe("activityOccurrences", () => {
  const club = { starts_on: "2026-09-01", ends_on: "2026-09-01", repeat_until: "2026-12-15" };

  it("expands weekly repeats inside the range only", () => {
    expect(activityOccurrences([club], "2026-12-01", "2026-12-31").map(item => item.starts_on))
      .toEqual(["2026-12-01", "2026-12-08", "2026-12-15"]);
    expect(activityOccurrences([club], "2026-08-01", "2026-08-31")).toEqual([]);
  });

  it("keeps an activity that started before the range", () => {
    const trip = { starts_on: "2026-11-28", ends_on: "2026-12-02", repeat_until: null };
    expect(activityOccurrences([trip], "2026-12-01", "2026-12-07")).toHaveLength(1);
    const weekly = { starts_on: "2026-11-27", ends_on: "2026-12-01", repeat_until: "2026-12-10" };
    expect(activityOccurrences([weekly], "2026-12-01", "2026-12-03").map(item => item.starts_on)).toEqual(["2026-11-27"]);
  });
});

describe("activityInputSchema", () => {
  const input = {
    institution_id: "019f0000-0000-7000-8000-000000000001",
    title: "Sports day",
    category: "sports",
    audience: "everyone",
    starts_on: "2026-12-01",
    ends_on: "2026-12-01",
  };

  it("refuses times and dates that run backwards", () => {
    expect(activityInputSchema.safeParse(input).success).toBe(true);
    expect(activityInputSchema.safeParse({ ...input, ends_on: "2026-11-30" }).success).toBe(false);
    expect(activityInputSchema.safeParse({ ...input, starts_at: "10:00" }).success).toBe(false);
    expect(activityInputSchema.safeParse({ ...input, starts_at: "10:00", ends_at: "09:00" }).success).toBe(false);
    expect(activityInputSchema.safeParse({ ...input, repeat_until: "2026-12-01" }).success).toBe(false);
  });
});

describe("createsCycle", () => {
  const items = [
    { id: "head", parent_id: null },
    { id: "deputy", parent_id: "head" },
    { id: "teacher", parent_id: "deputy" },
  ];
  it("refuses reporting to yourself or to someone below you", () => {
    expect(createsCycle(items, "head", "teacher")).toBe(true);
    expect(createsCycle(items, "head", "head")).toBe(true);
    expect(createsCycle(items, "teacher", "head")).toBe(false);
    expect(createsCycle(items, "deputy", null)).toBe(false);
  });
});

describe("codes and keys", () => {
  it("accepts app and recovery codes as people type them", () => {
    expect(signInCodeSchema.parse("123 456")).toBe("123456");
    expect(signInCodeSchema.parse("abcde-fghjk")).toBe("ABCDEFGHJK");
    expect(signInCodeSchema.safeParse("12345").success).toBe(false);
  });
  it("names actions after their route", () => {
    expect(auditActionKey("POST", "/api/fees/invoices/:id/cancel")).toBe("fees_invoices_cancel_post");
    expect(auditActionKey("PUT", "/api/people/roles/built-in/:role")).toBe("people_roles_built_in_put");
  });
});
