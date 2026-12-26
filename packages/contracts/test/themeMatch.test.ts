import { describe, expect, it } from "vitest";
import { hexToOklch, nearestThemeColor } from "../src";

describe("school colour matching", () => {
  it("converts hex to OKLCH", () => {
    const white = hexToOklch("#fff");
    expect(white?.[0]).toBeCloseTo(1, 3);
    expect(white?.[1]).toBeLessThan(0.001);
    expect(hexToOklch("not a colour")).toBeNull();
  });

  it.each([
    ["#002147", "blue"], // Oxford / navy blue
    ["#800000", "red"], // maroon
    ["#006b3f", "emerald"], // Ghana flag green
    ["#fcd116", "yellow"], // Ghana flag gold
    ["#ce1126", "red"], // Ghana flag red
    ["#4b0082", "purple"], // indigo dye
    ["#ff8c00", "orange"],
    ["#008080", "teal"],
  ])("maps %s to %s", (hex, expected) => {
    expect(nearestThemeColor(hex)).toBe(expected);
  });

  it("returns null for colours without a hue", () => {
    expect(nearestThemeColor("#000000")).toBeNull();
    expect(nearestThemeColor("#808080")).toBeNull();
    expect(nearestThemeColor("#ffffff")).toBeNull();
  });
});
