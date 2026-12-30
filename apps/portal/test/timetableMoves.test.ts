import type { TimetableEntry } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { findClash, moveLesson } from "../app/utils/timetableMoves";

const CLASS = "class-a";
function lesson(cell: string, values: Partial<TimetableEntry> = {}): TimetableEntry {
  const [weekday, slot] = cell.split(":") as [string, string];
  return {
    id: cell,
    class_group_id: CLASS,
    weekday: Number(weekday),
    slot_id: slot,
    course_id: "maths",
    teacher_user_id: "ama",
    room: "B1",
    ...values,
  };
}

describe("moving lessons on the timetable", () => {
  it("leaves the old square empty", () => {
    expect(moveLesson([
      lesson("1:p1"),
    ], "1:p1", "2:p3")).toEqual([
      {
        weekday: 2,
        slot_id: "p3",
        course_id: "maths",
        teacher_user_id: "ama",
        room: "B1",
      },
      {
        weekday: 1,
        slot_id: "p1",
        course_id: null,
        teacher_user_id: null,
        room: null,
      },
    ]);
  });

  it("swaps two lessons", () => {
    const week = [
      lesson("1:p1"),
      lesson("1:p2", { course_id: "art", teacher_user_id: "kofi", room: null }),
    ];
    expect(moveLesson(week, "1:p1", "1:p2").map(item => [item.slot_id, item.course_id])).toEqual([
      ["p2", "maths"],
      ["p1", "art"],
    ]);
  });

  it("does nothing without a lesson or a new place", () => {
    expect(moveLesson([], "1:p1", "1:p2")).toEqual([]);
    expect(moveLesson([
      lesson("1:p1"),
    ], "1:p1", "1:p1")).toEqual([]);
  });

  it("finds a teacher or room another class has at that time, for both sides of a swap", () => {
    const other = lesson("1:p1", { class_group_id: "class-b", teacher_user_id: "kofi", room: "Lab" });
    const week = [
      lesson("1:p1"),
      lesson("1:p2", { teacher_user_id: "kofi" }),
    ];
    expect(findClash(moveLesson(week, "1:p1", "1:p2"), [...week, other], CLASS)).toEqual({ kind: "teacher", classId: "class-b" });
    expect(findClash([
      {
        ...moveLesson(week, "1:p1", "1:p2")[0]!,
        slot_id: "p1",
        room: "lab",
      },
    ], [other], CLASS)).toEqual({ kind: "room", classId: "class-b" });
    expect(findClash(moveLesson([
      lesson("1:p2"),
    ], "1:p2", "1:p3"), [other], CLASS)).toBeNull();
  });
});
