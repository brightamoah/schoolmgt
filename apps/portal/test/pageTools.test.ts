import { describe, expect, it } from "vitest";
import { moveItem } from "../app/utils/moveItem";
import {
  formatCountdown,
  REFRESH_COOLDOWN_MS,
  refreshRemaining,
  startRefreshCooldown,
} from "../app/utils/refreshCooldown";

const NOW = 1_800_000_000_000;

describe("refresh cooldown", () => {
  it("lasts two minutes, for the refreshed page only", () => {
    const times = startRefreshCooldown({}, "/learners", NOW);
    expect(refreshRemaining(times, "/learners", NOW)).toBe(120_000);
    expect(refreshRemaining(times, "/learners", NOW + 119_000)).toBe(1000);
    expect(refreshRemaining(times, "/learners", NOW + 120_000)).toBe(0);
    expect(refreshRemaining(times, "/fees", NOW)).toBe(0);
  });

  it("keeps other running cooldowns, drops finished ones and stays small", () => {
    const times = startRefreshCooldown({ "/a": NOW + 5000, "/b": NOW - 1 }, "/c", NOW);
    expect(Object.keys(times)).toEqual(["/a", "/c"]);

    const many = Object.fromEntries(Array.from({ length: 50 }, (_, index) => [`/${index}`, NOW + 5000]));
    expect(Object.keys(startRefreshCooldown(many, "/c", NOW))).toHaveLength(20);
  });

  it("never waits longer than the cooldown when the clock was changed", () => {
    expect(refreshRemaining({ "/a": NOW + 9_000_000 }, "/a", NOW)).toBe(REFRESH_COOLDOWN_MS);
  });

  it("formats the time left", () => {
    expect(formatCountdown(120_000)).toBe("2:00");
    expect(formatCountdown(61_200)).toBe("1:02");
    expect(formatCountdown(400)).toBe("0:01");
  });
});

describe("moving a list entry", () => {
  it("moves up and down without changing the original", () => {
    const list = ["a", "b", "c", "d"];
    expect(moveItem(list, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(list, 3, 0)).toEqual(["d", "a", "b", "c"]);
    expect(list).toEqual(["a", "b", "c", "d"]);
  });

  it("ignores positions outside the list", () => {
    expect(moveItem(["a", "b"], 0, 2)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], -1, 0)).toEqual(["a", "b"]);
  });
});
