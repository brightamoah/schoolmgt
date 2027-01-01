import { z } from "zod";

/** Cards of the dashboard, each with the place it has before somebody moves it. */
export const DASHBOARD_CARDS = {
  kpis: "top",
  fees: "top",
  analytics: "top",
  attendance: "main",
  academics: "main",
  people: "main",
  account: "main",
  birthdays: "side",
  setup: "side",
  schools: "side",
  readiness: "side",
  devices: "side",
  domains: "side",
  shortcuts: "bottom",
} as const;
export type DashboardCard = keyof typeof DASHBOARD_CARDS;
export const dashboardCardSchema = z.enum(Object.keys(DASHBOARD_CARDS) as [DashboardCard, ...DashboardCard[]]);

/** `top` and `bottom` take the whole width, `main` and `side` are two columns between them. */
export const dashboardZoneSchema = z.enum(["top", "main", "side", "bottom"]);
export type DashboardZone = z.infer<typeof dashboardZoneSchema>;

/** Cards of the full width stay there, and cards of a column stay in a column. */
export function zoneWidth(zone: DashboardZone): "full" | "column" {
  return zone === "top" || zone === "bottom"
    ? "full"
    : "column";
}

const cardList = z.array(dashboardCardSchema).max(dashboardCardSchema.options.length);
export const dashboardLayoutSchema = z.object({
  top: cardList,
  main: cardList,
  side: cardList,
  bottom: cardList,
  hidden: cardList,
});
export type DashboardLayout = z.infer<typeof dashboardLayoutSchema>;

export function defaultDashboardLayout(): DashboardLayout {
  const layout: DashboardLayout = {
    top: [],
    main: [],
    side: [],
    bottom: [],
    hidden: [],
  };
  for (const card of dashboardCardSchema.options) layout[DASHBOARD_CARDS[card]].push(card);
  return layout;
}

/**
 * Makes a saved layout fit the cards there are now: every card once, in a place of its own width, and cards that were
 * added later where they normally are.
 */
export function completeDashboardLayout(saved: DashboardLayout | null | undefined): DashboardLayout {
  if (!saved) return defaultDashboardLayout();
  const seen = new Set<DashboardCard>();
  const layout: DashboardLayout = {
    top: [],
    main: [],
    side: [],
    bottom: [],
    hidden: [],
  };
  for (const zone of [...dashboardZoneSchema.options, "hidden"] as const) {
    for (const card of saved[zone]) {
      const fits = zone === "hidden" || zoneWidth(zone) === zoneWidth(DASHBOARD_CARDS[card]);
      if (!fits || seen.has(card)) continue;
      seen.add(card);
      layout[zone].push(card);
    }
  }
  for (const card of dashboardCardSchema.options) {
    if (!seen.has(card)) layout[DASHBOARD_CARDS[card]].push(card);
  }
  return layout;
}

/**
 * Moves a card in front of the card that is at `index` among the ones a person sees. Cards they do not see, such as
 * those of a module that is off, keep their place.
 */
export function moveDashboardCard(
  layout: DashboardLayout,
  card: DashboardCard,
  to: { zone: DashboardZone; index: number },
  isShown: (card: DashboardCard) => boolean = () => true,
): DashboardLayout {
  if (zoneWidth(to.zone) !== zoneWidth(DASHBOARD_CARDS[card])) return layout;
  const without = Object.fromEntries(Object.entries(layout)
    .map(([zone, cards]) => [
      zone,
      cards.filter(item => item !== card),
    ])) as DashboardLayout;
  const target = without[to.zone];
  const before = target.filter(isShown)[to.index];
  const at = before === undefined
    ? target.length
    : target.indexOf(before);
  return {
    ...without,
    [to.zone]: target.toSpliced(at, 0, card),
  };
}

/** `null` puts everything back where it was. */
export const saveDashboardLayoutRequestSchema = z.object({
  layout: dashboardLayoutSchema.nullable(),
});
