import type { DashboardLayout } from "../src";
import { describe, expect, it } from "vitest";
import { completeDashboardLayout, dashboardCardSchema, defaultDashboardLayout, moveDashboardCard } from "../src";

const all = (layout: DashboardLayout) => Object.values(layout).flat().sort();

describe("the order of the dashboard", () => {
  it("has every card once, whatever was saved", () => {
    const odd: DashboardLayout = {
      top: ["birthdays", "kpis"],
      main: ["people", "people"],
      side: [],
      bottom: [],
      hidden: ["devices", "people"],
    };
    const layout = completeDashboardLayout(odd);
    expect(all(layout)).toEqual([...dashboardCardSchema.options].sort());
    // A card of a column never takes the whole width.
    expect(layout.top).not.toContain("birthdays");
    expect(layout.side).toContain("birthdays");
    expect(layout.hidden).toEqual(["devices"]);
  });

  it("moves a card within a column and to the other one", () => {
    const start = defaultDashboardLayout();
    const first = moveDashboardCard(start, "account", { zone: "main", index: 0 });
    expect(first.main[0]).toBe("account");
    const other = moveDashboardCard(start, "birthdays", { zone: "main", index: 1 });
    expect(other.main[1]).toBe("birthdays");
    expect(other.side).not.toContain("birthdays");
    expect(all(other)).toEqual(all(start));
  });

  it("does not put a card where it does not fit", () => {
    const start = defaultDashboardLayout();
    expect(moveDashboardCard(start, "birthdays", { zone: "top", index: 0 })).toEqual(start);
  });

  it("counts only the cards somebody sees", () => {
    const start = defaultDashboardLayout();
    const seen = (card: string) => card !== "attendance";
    const moved = moveDashboardCard(start, "account", { zone: "main", index: 0 }, seen);
    expect(moved.main).toEqual([
      "attendance",
      "account",
      "academics",
      "people",
    ]);
    expect(moveDashboardCard(start, "academics", { zone: "main", index: 9 }, seen).main.at(-1)).toBe("academics");
  });
});
