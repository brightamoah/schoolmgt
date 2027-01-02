import { breakLength, hasBreak, SCHOOL_WEEK } from "@athena/contracts";

type Dates = { starts_on: string; ends_on: string };

/** Says how long the vacation between two terms is, and asks before planning terms without one. */
export function usePeriodBreaks() {
  const { t } = useI18n();
  const confirm = useConfirm();

  /** For example "2 weeks", "3 school days" or "4 weeks, 1 school day". */
  function duration(before: Dates, after: Dates): string {
    const length = breakLength(before, after);
    const weeks = Math.floor(length / SCHOOL_WEEK);
    const days = length % SCHOOL_WEEK;
    return [
      weeks > 0 && t("academics.periods.breakWeeks", { count: weeks }, weeks),
      days > 0 && t("academics.periods.breakDays", { count: days }, days),
    ].filter(Boolean).join(", ");
  }

  function breakLabel(before: Dates, after: Dates): string {
    return hasBreak(before, after)
      ? t("academics.periods.break", {
          duration: duration(before, after),
        })
      : t("academics.periods.noBreak");
  }

  /** The long vacation between two academic years. */
  function yearBreakLabel(before: Dates, after: Dates, name: string): string {
    return hasBreak(before, after)
      ? t("academics.periods.breakUntil", {
          name,
          duration: duration(before, after),
        })
      : t("academics.periods.noBreakUntil", { name });
  }

  function confirmNoBreak(previous: string, next: string): Promise<boolean> {
    return confirm({
      type: "warning",
      title: t("academics.periods.noBreakConfirm.title", { previous, next }),
      description: t("academics.periods.noBreakConfirm.description", { previous, next }),
      confirmLabel: t("academics.periods.noBreakConfirm.action"),
    });
  }

  return { breakLabel, yearBreakLabel, confirmNoBreak };
}
