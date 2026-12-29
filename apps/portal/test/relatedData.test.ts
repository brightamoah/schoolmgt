import type { NuxtApp } from "#app";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isRelated, rememberRequest, showsData, updateRelated } from "../app/utils/relatedData";

vi.mock("../app/utils/fetchCache", () => ({
  refreshInBackground: vi.fn(),
}));

describe("isRelated", () => {
  it("knows what else shows a change", () => {
    expect(isRelated("/api/fees/payments", "/api/fees/invoices")).toBe(true);
    expect(isRelated("/api/fees/payments", "/api/dashboard")).toBe(true);
    expect(isRelated("/api/academics/classes", "/api/attendance/day")).toBe(true);
    expect(isRelated("/api/fees/payments", "/api/people/members")).toBe(false);
    expect(isRelated("/api/unknown/x", "/somewhere")).toBe(false);
  });
});

describe("updateRelated", () => {
  const asked = vi.fn(async (_url: string, _options: unknown) => "new");
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("$fetch", asked);
    asked.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("reloads kept data of the same area once, but not what is on screen or unrelated", async () => {
    const app = {
      payload: {
        data: { invoices: "old", open: "old", members: "old" },
      },
    } as unknown as NuxtApp;
    vi.setSystemTime(Date.now() + 10 * 60_000);
    rememberRequest("invoices", {
      url: "/api/fees/invoices",
      query: { page: 1 },
    });
    rememberRequest("open", { url: "/api/fees/summary", query: {} });
    rememberRequest("members", { url: "/api/people/members", query: {} });
    rememberRequest("gone", { url: "/api/fees/items", query: {} });
    showsData("open", 1);

    updateRelated(app, "/api/fees/payments");
    updateRelated(app, "/api/fees/payments");
    await vi.advanceTimersByTimeAsync(1000);

    expect(asked).toHaveBeenCalledTimes(1);
    expect(asked).toHaveBeenCalledWith("/api/fees/invoices", {
      method: "GET",
      query: { page: 1 },
    });
    expect(app.payload.data).toEqual({ invoices: "new", open: "old", members: "old" });
    showsData("open", -1);
  });
});
