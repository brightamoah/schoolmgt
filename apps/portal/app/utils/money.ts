import type { InvoiceState } from "@athena/contracts";
import { formatMoney } from "@athena/contracts";

export { currencyDigits, formatMoney, fromMinorUnits, toMinorUnits } from "@athena/contracts";

export const invoiceStateColor: Record<InvoiceState, "neutral" | "info" | "success" | "error" | "warning"> = {
  unpaid: "warning",
  part_paid: "info",
  paid: "success",
  overdue: "error",
  cancelled: "neutral",
};

/** Short amounts for chart axes, such as GH₵12K. */
export function formatMoneyCompact(amount: number, currency: string, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(amount);
}

export function useMoney(currency: () => string) {
  const { locale } = useI18n();
  return (amountMinor: number): string => formatMoney(amountMinor, currency(), locale.value);
}
