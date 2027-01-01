import type { DashboardLayout } from "../src";
import { describe, expect, it } from "vitest";
import {
  cardWidth,
  completeDashboardLayout,
  dashboardCardSchema,
  defaultDashboardLayout,
  hideDashboardCard,
  moveDashboardCard,
  nextCardWidth,
  resizeDashboardCard,
  showDashboardCard,
} from "../src";

function all(layout: DashboardLayout) {
  return [
    ...layout.cards,
    ...layout.hidden,
  ].sort();
}

describe("the order of the dashboard", () => {
  it("has every card once, whatever was saved", () => {
    const odd: DashboardLayout = {
      cards: ["birthdays", "chartTrend", "birthdays"],
      hidden: ["devices", "birthdays"],
      widths: {
        birthdays: 6,
        // Fixed full-width strip ignores narrow widths
        kpis: 4,
      },
    };
    const layout = completeDashboardLayout(odd);
    expect(all(layout)).toEqual([...dashboardCardSchema.options].sort());
    expect(layout.cards.indexOf("birthdays")).toBeLessThan(layout.cards.indexOf("chartTrend"));
    // New cards come after the one they normally follow, not at the end.
    expect(layout.cards[0]).toBe("kpis");
    expect(layout.cards[layout.cards.indexOf("chartTrend") + 1]).toBe("chartCommunity");
    expect(layout.hidden).toEqual(["devices"]);
    expect(cardWidth(layout, "birthdays")).toBe(6);
    expect(cardWidth(layout, "kpis")).toBe(12);
  });

  it("moves any single card anywhere, including birthdays right beside a chart", () => {
    const start = defaultDashboardLayout();
    const trendIndex = start.cards.indexOf("chartTrend");
    const moved = moveDashboardCard(start, "birthdays", trendIndex + 1);
    expect(moved.cards[trendIndex]).toBe("chartTrend");
    expect(moved.cards[trendIndex + 1]).toBe("birthdays");
    expect(all(moved)).toEqual(all(start));
  });

  it("counts only the cards somebody sees when computing drop positions", () => {
    const start = defaultDashboardLayout();
    const seen = (card: string) => card !== "kpis" && card !== "fees";
    const moved = moveDashboardCard(start, "birthdays", 0, seen);
    // Invisible kpis/fees remain in front; birthdays lands before the first visible card (chartTrend)
    expect(moved.cards.slice(0, 4)).toEqual([
      "kpis",
      "fees",
      "birthdays",
      "chartTrend",
    ]);
    expect(moveDashboardCard(start, "birthdays", 99, seen).cards.at(-1)).toBe("birthdays");
  });

  it("resizes cards within allowed widths and hides/restores individual cards", () => {
    const start = defaultDashboardLayout();
    expect(cardWidth(start, "birthdays")).toBe(4);
    const wider = resizeDashboardCard(start, "birthdays", nextCardWidth(start, "birthdays"));
    expect(cardWidth(wider, "birthdays")).toBe(6);
    // Fixed strips cannot be resized
    expect(resizeDashboardCard(start, "kpis", 4)).toEqual(start);

    const hidden = hideDashboardCard(wider, "chartSex");
    expect(hidden.cards).not.toContain("chartSex");
    expect(hidden.hidden).toContain("chartSex");

    const restored = showDashboardCard(hidden, "chartSex");
    expect(restored.cards.at(-1)).toBe("chartSex");
    expect(restored.hidden).not.toContain("chartSex");
  });
});
