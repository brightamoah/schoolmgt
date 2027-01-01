import { z } from "zod";

/** Column spans on the 12-column desktop dashboard grid. */
export const dashboardCardWidthSchema = z.union([
  z.literal(4),
  z.literal(6),
  z.literal(8),
  z.literal(12),
]);
export type DashboardCardWidth = z.infer<typeof dashboardCardWidthSchema>;

/**
 * Every individual card on the dashboard in its default order, with its default span on the
 * 12-column desktop grid. Every card moves freely across the single board so cards such as
 * birthdays can sit right beside any chart or summary card.
 */
export const DASHBOARD_CARDS = {
  kpis: 12,
  fees: 12,
  chartTrend: 8,
  chartCommunity: 4,
  chartAttendanceByClass: 12,
  chartLevels: 8,
  chartSex: 4,
  attendance: 8,
  birthdays: 4,
  academics: 8,
  setup: 4,
  people: 8,
  schools: 4,
  account: 6,
  institution: 6,
  readiness: 4,
  devices: 4,
  domains: 4,
  shortcuts: 12,
} as const satisfies Record<string, DashboardCardWidth>;

export type DashboardCard = keyof typeof DASHBOARD_CARDS;
export const dashboardCardSchema = z.enum(Object.keys(DASHBOARD_CARDS) as [DashboardCard, ...DashboardCard[]]);

const FIXED_FULL_CARDS = new Set<DashboardCard>(["kpis", "fees", "shortcuts"]);
const WIDE_CHART_CARDS = new Set<DashboardCard>(["chartTrend", "chartAttendanceByClass", "chartLevels"]);

/** Widths a card supports when resized on desktop; fixed strips stay full width. */
export function allowedCardWidths(card: DashboardCard): readonly DashboardCardWidth[] {
  if (FIXED_FULL_CARDS.has(card)) return [12];
  if (WIDE_CHART_CARDS.has(card)) return [6, 8, 12];
  return [4, 6, 8, 12];
}

const cardList = z.array(dashboardCardSchema).max(dashboardCardSchema.options.length);
export const dashboardLayoutSchema = z.object({
  cards: cardList,
  hidden: cardList,
  widths: z.partialRecord(dashboardCardSchema, dashboardCardWidthSchema).optional(),
});
export type DashboardLayout = z.infer<typeof dashboardLayoutSchema>;

export function defaultDashboardLayout(): DashboardLayout {
  return {
    cards: [...dashboardCardSchema.options],
    hidden: [],
    widths: {},
  };
}

/** Active 12-column span for a card, falling back to its default if unsaved or invalid. */
export function cardWidth(layout: DashboardLayout, card: DashboardCard): DashboardCardWidth {
  const custom = layout.widths?.[card];
  if (custom && allowedCardWidths(card).includes(custom)) return custom;
  return DASHBOARD_CARDS[card];
}

/** Next allowed width when cycling a card's size in arrange mode. */
export function nextCardWidth(layout: DashboardLayout, card: DashboardCard): DashboardCardWidth {
  const allowed = allowedCardWidths(card);
  const current = cardWidth(layout, card);
  const index = allowed.indexOf(current);
  return allowed[(index + 1) % allowed.length] ?? DASHBOARD_CARDS[card];
}

/**
 * Makes a saved layout fit the cards there are now: every card appears once, widths stay within
 * each card's allowed spans, and a new card comes after the card it follows in the normal order.
 */
export function completeDashboardLayout(saved: DashboardLayout | null | undefined): DashboardLayout {
  if (!saved) return defaultDashboardLayout();

  const seen = new Set<DashboardCard>();
  const cards: DashboardCard[] = [];
  const hidden: DashboardCard[] = [];
  const widths: Partial<Record<DashboardCard, DashboardCardWidth>> = {};

  for (const card of saved.cards) {
    if (seen.has(card)) continue;
    seen.add(card);
    cards.push(card);
  }
  for (const card of saved.hidden) {
    if (seen.has(card)) continue;
    seen.add(card);
    hidden.push(card);
  }
  dashboardCardSchema.options.forEach((card, index, all) => {
    if (seen.has(card)) return;
    const before = all.slice(0, index).findLast(item => cards.includes(item));
    cards.splice(before
      ? cards.indexOf(before) + 1
      : 0, 0, card);
  });

  if (saved.widths) {
    for (const card of dashboardCardSchema.options) {
      const custom = saved.widths[card];
      if (custom && custom !== DASHBOARD_CARDS[card] && allowedCardWidths(card).includes(custom)) {
        widths[card] = custom;
      }
    }
  }

  return { cards, hidden, widths };
}

/**
 * Moves a card to `toIndex` among the cards a person currently sees. Cards they do not see
 * (for example from a disabled module) stay in place.
 */
export function moveDashboardCard(
  layout: DashboardLayout,
  card: DashboardCard,
  toIndex: number,
  isShown: (card: DashboardCard) => boolean = () => true,
): DashboardLayout {
  const cards = layout.cards.filter(item => item !== card);
  const hidden = layout.hidden.filter(item => item !== card);
  const visible = cards.filter(isShown);
  const clamped = Math.max(0, Math.min(toIndex, visible.length));
  const before = visible[clamped];
  const at = before === undefined
    ? cards.length
    : cards.indexOf(before);

  return {
    ...layout,
    cards: cards.toSpliced(at, 0, card),
    hidden,
  };
}

/** Changes one card's desktop grid span, keeping stored JSON clean when back at the default. */
export function resizeDashboardCard(
  layout: DashboardLayout,
  card: DashboardCard,
  width: DashboardCardWidth,
): DashboardLayout {
  if (!allowedCardWidths(card).includes(width)) return layout;
  const widths: Partial<Record<DashboardCard, DashboardCardWidth>> = { ...layout.widths };
  if (width === DASHBOARD_CARDS[card]) {
    delete widths[card];
  }
  else {
    widths[card] = width;
  }
  return { ...layout, widths };
}

export function hideDashboardCard(layout: DashboardLayout, card: DashboardCard): DashboardLayout {
  return {
    ...layout,
    cards: layout.cards.filter(item => item !== card),
    hidden: layout.hidden.includes(card)
      ? layout.hidden
      : [...layout.hidden, card],
  };
}

export function showDashboardCard(layout: DashboardLayout, card: DashboardCard): DashboardLayout {
  if (layout.cards.includes(card)) return layout;
  return {
    ...layout,
    cards: [...layout.cards, card],
    hidden: layout.hidden.filter(item => item !== card),
  };
}

/** `null` puts everything back where it was. */
export const saveDashboardLayoutRequestSchema = z.object({
  layout: dashboardLayoutSchema.nullable(),
});
