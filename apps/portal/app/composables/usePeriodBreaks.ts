import { breakDays, hasBreak } from "@athena/contracts";

type Dates = { starts_on: string; ends_on: string };

/** Says how long the vacation between two terms is, and asks before planning terms without one. */
export function usePeriodBreaks() {
  const { t } = useI18n();
  const confirm = useConfirm();

  function breakLabel(before: Dates, after: Dates): string {
    if (!hasBreak(before, after)) return t("academics.periods.noBreak");
    const days = breakDays(before, after);
    const weeks = Math.round(days / 7);
    return t("academics.periods.break", {
      duration: weeks >= 2
        ? t("academics.periods.breakWeeks", { count: weeks }, weeks)
        : t("academics.periods.breakDays", { count: days }, days),
    });
  }

  function confirmNoBreak(previous: string, next: string): Promise<boolean> {
    return confirm({
      type: "warning",
      title: t("academics.periods.noBreakConfirm.title", { previous, next }),
      description: t("academics.periods.noBreakConfirm.description", { previous, next }),
      confirmLabel: t("academics.periods.noBreakConfirm.action"),
    });
  }

  return { breakLabel, confirmNoBreak };
}
