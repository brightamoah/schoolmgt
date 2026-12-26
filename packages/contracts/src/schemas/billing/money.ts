import { z } from "zod";

/** Money is a whole number of the currency's smallest unit (pesewas, cents, francs). */
export const minorAmountSchema = z.number().int().min(0).max(1_000_000_000_000);
export const positiveMinorAmountSchema = minorAmountSchema.min(1);

const digitsCache = new Map<string, number>();

/** Decimal places of a currency: 2 for GHS, 0 for XOF, 3 for TND. */
export function currencyDigits(currency: string): number {
  let digits = digitsCache.get(currency);
  if (digits === undefined) {
    digits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
    digitsCache.set(currency, digits);
  }
  return digits;
}

export function toMinorUnits(amount: number, currency: string): number {
  return Math.round(Number(`${amount}e${currencyDigits(currency)}`));
}

export function fromMinorUnits(amountMinor: number, currency: string): number {
  return amountMinor / 10 ** currencyDigits(currency);
}

export function formatMoney(amountMinor: number, currency: string, locale = "en"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(fromMinorUnits(amountMinor, currency));
}
