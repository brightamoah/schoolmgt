import { describe, expect, it } from "vitest";
import { chunk, mailJobIds, nextRetry, whyNotSentInDev } from "../src/utils/deliveryRules";

const now = new Date("2026-12-28T12:00:00Z");
const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000);

describe("retries", () => {
  it("waits longer after every failure, then gives up", () => {
    const waits = [1, 2, 3, 4, 5, 6].map(attempts => nextRetry({ template: "notice", attempts, createdAt: now }, now));
    expect(waits).toEqual([60, 300, 1200, 3600, 10800, null]);
  });

  it("stops early for links that run out", () => {
    expect(nextRetry({
      template: "reset_password",
      attempts: 2,
      createdAt: minutesAgo(2),
    }, now)).toBe(300);
    expect(nextRetry({
      template: "reset_password",
      attempts: 3,
      createdAt: minutesAgo(50),
    }, now)).toBeNull();
    expect(nextRetry({
      template: "invitation",
      attempts: 3,
      createdAt: minutesAgo(50),
    }, now)).toBe(1200);
  });
});

it("only really sends in development with a real server and a real address", () => {
  expect(whyNotSentInDev("smtp.invalid", "ama@gmail.com")).toContain("no mail server");
  expect(whyNotSentInDev("smtp.example.com", "ama@gmail.com")).toContain("no mail server");
  expect(whyNotSentInDev("smtp.resend.com", "teacher@akoma.localhost")).toContain("made-up address");
  expect(whyNotSentInDev("smtp.resend.com", "ama@gmail.com")).toBeNull();
  expect(whyNotSentInDev("localhost", "ama@latest.com")).toBeNull();
});

it("splits a list into parts", () => {
  expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([
    [1, 2],
    [3, 4],
    [5],
  ]);
  expect(chunk([], 2)).toEqual([]);
});

it("puts few invoices and receipts in a job, because each one draws a PDF", () => {
  const messages = (template: "notice" | "invoice" | "receipt", amount: number) =>
    Array.from({ length: amount }, (_, index) => ({ id: `${template}${index}`, template }));
  const jobs = mailJobIds([
    ...messages("invoice", 3),
    ...messages("receipt", 2),
    ...messages("notice", 12),
  ]);
  expect(jobs.map(ids => ids.length)).toEqual([
    10,
    2,
    2,
    2,
    1,
  ]);
  expect(new Set(jobs.flat()).size).toBe(17);
});
