import { describe, expect, it } from "vitest";
import { distinctChartNames, planChartLabels, shortChartLabel } from "../app/utils/chartLabels";

const classes = Array.from({ length: 18 }, (_, index) => `Primary ${index + 1} A`);

describe("names under a bar chart", () => {
  it("stay straight while they fit", () => {
    expect(planChartLabels(["KG1", "KG2", "JHS 1"], 500)).toEqual({ rotate: 0, every: 1 });
  });

  it("slant when they do not, and no bar loses its name", () => {
    expect(planChartLabels(classes, 640)).toEqual({ rotate: -40, every: 1 });
    expect(planChartLabels(classes, 330)).toEqual({ rotate: -60, every: 1 });
    expect(planChartLabels(classes, 280)).toEqual({ rotate: -90, every: 1 });
  });

  it("skip evenly only when bars are narrower than a line of text", () => {
    expect(planChartLabels([
      ...classes,
      ...classes,
    ], 300)).toEqual({ rotate: -90, every: 2 });
  });

  it("keep two bars with the same name apart", () => {
    const names = distinctChartNames(["Ama", "Kofi", "Ama"]);
    expect(new Set(names).size).toBe(3);
    expect(names[2]?.replaceAll("\u200B", "")).toBe("Ama");
  });

  it("end in dots when very long", () => {
    expect(shortChartLabel("Senior High General Science")).toBe("Senior High Gen…");
    expect(shortChartLabel("Primary 1 A")).toBe("Primary 1 A");
  });
});
