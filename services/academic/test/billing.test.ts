import { currencyDigits, invoiceState, toMinorUnits } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { formatBillingNumber, lastMonths, linesFor, planAllocations } from "../src/utils/billingRules";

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

  it("formats numbers and months", () => {
    expect(formatBillingNumber("receipt", " akm ", 2026, 42)).toBe("RCT/AKM/2026/00042");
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
