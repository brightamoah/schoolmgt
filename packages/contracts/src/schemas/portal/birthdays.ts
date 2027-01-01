import { z } from "zod";
import { addDays, daysBetween } from "../attendance/rules";
import { apiEnvelopeSchema, institutionScopeSchema, isoDateSchema, uuidV7Schema } from "../common";
import { accountSessionSchema } from "../identity/account";

const MAX_DAYS = 62;
const range = { from: isoDateSchema, to: isoDateSchema };
function checkRange(input: { from: string; to: string }, ctx: z.RefinementCtx) {
  const days = daysBetween(input.from, input.to);
  if (days < 0 || days >= MAX_DAYS) {
    ctx.addIssue({
      code: "custom",
      path: ["to"],
      message: "The date range is not valid.",
    });
  }
}

export const birthdayQuerySchema = z.object({ institution_id: uuidV7Schema, ...range }).superRefine(checkRange);
export const learnerBirthdayQuerySchema = z.object({
  ...institutionScopeSchema.shape,
  ...range,
}).superRefine(checkRange);
export const staffBirthdayQuerySchema = z
  .object({
    ...accountSessionSchema.shape,
    institution_id: uuidV7Schema,
    ...range,
  })
  .superRefine(checkRange);

const person = {
  id: uuidV7Schema,
  name: z.string(),
  /** The day it is celebrated in the range asked for. */
  date: isoDateSchema,
};
export const birthdaySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("learner"),
    ...person,
    /** The age they reach that day. */
    turns: z.number().int().nonnegative(),
    class_name: z.string().nullable(),
    photo_version: z.string().nullable(),
  }),
  // Colleagues see the day, never the year or the age.
  z.object({
    kind: z.literal("staff"),
    ...person,
  }),
]);
export type Birthday = z.infer<typeof birthdaySchema>;
export const birthdayListResponseSchema = apiEnvelopeSchema(z.array(birthdaySchema));

const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** `MM-DD` of every birthday celebrated in the range. Somebody born on 29 February celebrates on the 28th in other years. */
export function birthdayKeys(from: string, to: string): string[] {
  const keys = new Set<string>();
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const key = date.slice(5);
    keys.add(key);
    if (key === "02-28" && !isLeapYear(Number(date.slice(0, 4)))) keys.add("02-29");
  }
  return [...keys];
}

/** The day in the range on which somebody celebrates, or null when they do not. */
export function birthdayIn(dateOfBirth: string, from: string, to: string): string | null {
  const key = dateOfBirth.slice(5);
  for (const year of new Set([
    from.slice(0, 4),
    to.slice(0, 4),
  ])) {
    const date = key === "02-29" && !isLeapYear(Number(year))
      ? `${year}-02-28`
      : `${year}-${key}`;
    if (date >= from && date <= to && date >= dateOfBirth) return date;
  }
  return null;
}

/** How many days the dashboard looks ahead, today included. */
export const BIRTHDAY_DAYS = 14;

/** Day first, then name. */
export function sortBirthdays<T extends { date: string; name: string }>(items: T[]): T[] {
  return items.toSorted((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}
