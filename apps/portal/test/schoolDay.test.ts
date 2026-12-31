import { slotProblems } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { changeTimes, minutesOf } from "../app/utils/schoolDay";

function slot(text: string) {
  const [starts_at = "", ends_at = ""] = text.split("-");
  return { starts_at, ends_at };
}
const show = (day: { starts_at: string; ends_at: string }[]) => day.map(item => `${item.starts_at}-${item.ends_at}`);
// The gap of ten minutes before the last period is meant to stay.
const day = [
  "08:00-08:40",
  "08:40-09:20",
  "09:20-09:50",
  "10:00-10:40",
].map(slot);

describe("times of a school day", () => {
  it("moves the end and everything later when a duration changes", () => {
    expect(show(changeTimes(day, 1, { minutes: 60 }))).toEqual([
      "08:00-08:40",
      "08:40-09:40",
      "09:40-10:10",
      "10:20-11:00",
    ]);
  });

  it("keeps the duration when the start changes, earlier as well", () => {
    expect(show(changeTimes(day, 0, { starts_at: "07:30" }))).toEqual([
      "07:30-08:10",
      "08:10-08:50",
      "08:50-09:20",
      "09:30-10:10",
    ]);
  });

  it("changes the duration when the end changes", () => {
    const next = changeTimes(day, 3, { ends_at: "11:00" });
    expect(minutesOf(next[3]!)).toBe(60);
    expect(show(next).slice(0, 3)).toEqual(show(day).slice(0, 3));
  });

  it("clears an overlap that was already there, whatever the order of the list", () => {
    const next = changeTimes([
      slot("09:00-09:40"),
      slot("08:00-08:40"),
      slot("08:30-09:10"),
    ], 1, { minutes: 45 });
    expect(show(next)).toEqual(["09:25-10:05", "08:00-08:45", "08:45-09:25"]);
    expect(slotProblems(next)).toEqual([]);
  });

  it("leaves the rest alone while a time is missing, wrong or past midnight", () => {
    expect(show(changeTimes(day, 0, { ends_at: "" })).slice(1)).toEqual(show(day).slice(1));
    expect(show(changeTimes(day, 0, { ends_at: "07:00" })).slice(1)).toEqual(show(day).slice(1));
    expect(show(changeTimes(day, 0, { starts_at: "22:00" }))).toEqual([
      "22:00-22:40",
      ...show(day).slice(1),
    ]);
  });
});
