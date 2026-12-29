import {
  currencyDigits,
  DEFAULT_NUMBER_FORMATS,
  formatDocumentNumber,
  insertNumberPatternToken,
  invoiceState,
  moveNumberPatternPart,
  numberKindSchema,
  numberPatternProblem,
  parseNumberPatternParts,
  removeNumberPatternPart,
  saveNumberingRequestSchema,
  toMinorUnits,
} from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { lastMonths, linesFor, planAllocations } from "../src/utils/billingRules";

const early = { id: "i1", totalMinor: 100, dueOn: "2026-01-10" };
const late = { id: "i2", totalMinor: 200, dueOn: "2026-05-10" };
const first = { id: "p1", amountMinor: 150, receivedOn: "2026-01-05" };

describe("planAllocations", () => {
  it("settles the invoice due first and carries on to the next", () => {
    expect(planAllocations([late, early], [first], [])).toEqual([
      { paymentId: "p1", invoiceId: "i1", amountMinor: 100 },
      { paymentId: "p1", invoiceId: "i2", amountMinor: 50 },
    ]);
  });

  it("leaves what no invoice needs as credit", () => {
    const plan = planAllocations([early], [first], []);
    expect(plan.reduce((sum, item) => sum + item.amountMinor, 0)).toBe(100);
  });

  it("keeps existing allocations when a new invoice is due earlier", () => {
    const existing = [
      { paymentId: "p1", invoiceId: "i2", amountMinor: 150 },
    ];
    expect(planAllocations([early, late], [first], existing)).toEqual(existing);
  });

  it("frees money from cancelled invoices, reversed payments and discounts", () => {
    const existing = [
      { paymentId: "p1", invoiceId: "gone", amountMinor: 80 },
      { paymentId: "reversed", invoiceId: "i1", amountMinor: 100 },
      { paymentId: "p1", invoiceId: "i2", amountMinor: 70 },
    ];
    expect(planAllocations([
      early,
      { ...late, totalMinor: 50 },
    ], [first], existing)).toEqual([
      { paymentId: "p1", invoiceId: "i2", amountMinor: 50 },
      { paymentId: "p1", invoiceId: "i1", amountMinor: 100 },
    ]);
  });
});

describe("billing helpers", () => {
  it("picks the lines of day and boarding learners", () => {
    const lines = [
      { audience: "all" as const },
      { audience: "day" as const },
      { audience: "boarding" as const },
    ];
    expect(linesFor(lines, "day")).toHaveLength(2);
    expect(linesFor([lines[2]!], "day")).toEqual([]);
  });

  it("numbers in the school's own format", () => {
    const at = { code: " laps ", date: "2026-12-28", sequence: 42 };
    expect(formatDocumentNumber({ pattern: "INV/{CODE}/{YEAR}/{NUMBER}", digits: 5 }, at)).toBe("INV/LAPS/2026/00042");
    expect(formatDocumentNumber({ pattern: "{YY}{MONTH}-{NUMBER}", digits: 1 }, at)).toBe("2612-42");
    expect(formatDocumentNumber({ pattern: "B{NUMBER}", digits: 1 }, { ...at, sequence: 12345 })).toBe("B12345");
  });

  it("refuses formats that would repeat or lose numbers", () => {
    expect(numberPatternProblem("INV/{YEAR}/{NUMBER}", "yearly")).toBeNull();
    expect(numberPatternProblem("INV-{NUMBER}", "never")).toBeNull();
    expect(numberPatternProblem("INV-{NUMBER}", "yearly")).toBe("year");
    expect(numberPatternProblem("INV/{YEAR}", "yearly")).toBe("number");
    expect(numberPatternProblem("{NUMBER}/{NUMBER}", "never")).toBe("number");
    expect(numberPatternProblem("INV<{NUMBER}>", "never")).toBe("characters");
    expect(numberPatternProblem("{CLASS}/{NUMBER}", "never")).toBe("characters");
    // Admission numbers follow the rule of the learner form.
    expect(numberPatternProblem("ADM {NUMBER}", "never")).toBeNull();
    expect(numberPatternProblem("ADM {NUMBER}", "never", "admission")).toBe("admission");
    expect(numberPatternProblem("/{CODE}/{NUMBER}", "never", "admission")).toBe("admission");
    expect(numberPatternProblem("adm-{NUMBER}", "never", "admission")).toBeNull();
  });

  it("reorders, inserts and removes draggable pattern parts cleanly", () => {
    expect(parseNumberPatternParts("INV/{CODE}/{YEAR}/{NUMBER}").parts.map(part => part.value)).toEqual([
      "INV",
      "{CODE}",
      "{YEAR}",
      "{NUMBER}",
    ]);
    // Drag Year before School code.
    expect(moveNumberPatternPart("INV/{CODE}/{YEAR}/{NUMBER}", 2, 1)).toBe("INV/{YEAR}/{CODE}/{NUMBER}");
    expect(moveNumberPatternPart("{CODE}/{YEAR}/{NUMBER}", 1, 0)).toBe("{YEAR}/{CODE}/{NUMBER}");
    // Preserves hyphen or empty separators.
    expect(moveNumberPatternPart("INV-{YEAR}-{NUMBER}", 1, 0)).toBe("{YEAR}-INV-{NUMBER}");
    expect(insertNumberPatternToken("INV/{CODE}/{NUMBER}", "{YEAR}", 1)).toBe("INV/{YEAR}/{CODE}/{NUMBER}");
    expect(insertNumberPatternToken("INV/{CODE}/{NUMBER}", "{MONTH}")).toBe("INV/{CODE}/{MONTH}/{NUMBER}");
    expect(removeNumberPatternPart("INV/{CODE}/{YEAR}/{NUMBER}", 1)).toBe("INV/{YEAR}/{NUMBER}");
    // Cannot remove {NUMBER}.
    expect(removeNumberPatternPart("INV/{YEAR}/{NUMBER}", 2)).toBe("INV/{YEAR}/{NUMBER}");
  });

  it("gives every numbering kind a valid default and allows saving one item at a time", () => {
    for (const kind of numberKindSchema.options) {
      const format = DEFAULT_NUMBER_FORMATS[kind];
      expect(numberPatternProblem(format.pattern, format.reset)).toBeNull();
    }
    const id = "01a29aed-32c6-7894-b461-0a320fd0265f";
    expect(saveNumberingRequestSchema.safeParse({
      institution_id: id,
      admission: {
        pattern: "{YEAR}/{CODE}/{NUMBER}",
        digits: 4,
        reset: "yearly",
        next_number: null,
      },
    }).success).toBe(true);
    expect(saveNumberingRequestSchema.safeParse({ institution_id: id }).success).toBe(false);
  });

  it("lists the last months", () => {
    expect(lastMonths("2027-02-15")).toEqual([
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
    ]);
  });

  it("converts to minor units without rounding errors", () => {
    expect(toMinorUnits(1.005, "TND")).toBe(1005);
    expect(toMinorUnits(19.99, "GHS")).toBe(1999);
    expect(toMinorUnits(500, "XOF")).toBe(500);
    expect(currencyDigits("GHS")).toBe(2);
  });

  it("works out the invoice state", () => {
    const base = {
      status: "issued" as const,
      paidMinor: 0,
      balanceMinor: 100,
      dueOn: "2026-05-10",
    };
    expect(invoiceState(base, "2026-05-10")).toBe("unpaid");
    expect(invoiceState({ ...base, paidMinor: 10, balanceMinor: 90 }, "2026-05-01")).toBe("part_paid");
    expect(invoiceState(base, "2026-05-11")).toBe("overdue");
    expect(invoiceState({ ...base, paidMinor: 100, balanceMinor: 0 }, "2027-01-01")).toBe("paid");
    expect(invoiceState({ ...base, status: "cancelled" }, "2027-01-01")).toBe("cancelled");
  });
});
