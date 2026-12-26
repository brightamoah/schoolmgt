import { describe, expect, it } from "vitest";
import {
  createClassGroupRequestSchema,
  createCourseRequestSchema,
  mailPurposeOf,
  mailSendersSchema,
  mailTemplateSchema,
} from "../src";

const institution = "01a29aee-2c60-7a0c-8139-9f7ec1836e01";
const year = "01a29aee-2c60-7a0c-8139-9f7ec1836e02";
const otherYear = "01a29aee-2c60-7a0c-8139-9f7ec1836e03";

describe("adding several entries at once", () => {
  const parse = (items: unknown[]) => createCourseRequestSchema.safeParse({ institution_id: institution, items });

  it("accepts one or many", () => {
    expect(parse([
      { code: "math", name: "Mathematics" },
    ]).data?.items[0]?.code).toBe("MATH");
    expect(parse([
      { code: "MATH", name: "Mathematics" },
      { code: "ENG", name: "English" },
    ]).success).toBe(true);
  });

  it("refuses none, too many and the same code twice", () => {
    expect(parse([]).success).toBe(false);
    expect(parse(Array.from({ length: 51 }, (_, i) => ({ code: `S${i}`, name: "Subject" }))).success).toBe(false);
    expect(parse([
      { code: "MATH", name: "Mathematics" },
      { code: "math", name: "Maths" },
    ]).success).toBe(false);
  });

  it("keeps classes to one year per request", () => {
    const classes = (second: string) => createClassGroupRequestSchema.safeParse({
      institution_id: institution,
      items: [
        { academic_year_id: year, code: "A", name: "A" },
        { academic_year_id: second, code: "B", name: "B" },
      ],
    }).success;
    expect(classes(year)).toBe(true);
    expect(classes(otherYear)).toBe(false);
  });
});

describe("email senders", () => {
  it("gives every email a purpose", () => {
    expect(Object.keys(mailPurposeOf).sort()).toEqual([...mailTemplateSchema.options].sort());
  });

  it("reads an empty address as not set and refuses a wrong one", () => {
    const empty = { from_email: "", reply_to: "" };
    expect(mailSendersSchema.parse({ account: empty, invitation: empty, admissions: {} }).account)
      .toEqual({ from_email: null, reply_to: null });
    expect(mailSendersSchema.safeParse({
      account: { from_email: "nope" },
      invitation: {},
      admissions: {},
    }).success).toBe(false);
  });
});
