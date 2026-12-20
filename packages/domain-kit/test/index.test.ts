import { describe, expect, it } from "vitest";
import { DomainError, err, isErr, isOk, isUuidV7, ok, uuidv7 } from "../src/index";

describe("result", () => {
  it("narrows success and failure", () => {
    const success = ok(42);
    const failure = err("nope");

    expect(isOk(success)).toBe(true);
    expect(isErr(failure)).toBe(true);
    expect(success).toEqual({ ok: true, value: 42 });
  });
});

describe("domainError", () => {
  it("carries a stable code and details", () => {
    const error = new DomainError("CAPACITY_EXCEEDED", "Section is full", { section_id: "s1" });
    expect(error.code).toBe("CAPACITY_EXCEEDED");
    expect(error.details).toEqual({ section_id: "s1" });
  });
});

describe("uuidv7", () => {
  it("creates a version 7 UUID", () => {
    const id = uuidv7(1_700_000_000_000);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(isUuidV7(id)).toBe(true);
  });

  it("rejects UUIDv4", () => {
    expect(isUuidV7(crypto.randomUUID())).toBe(false);
  });

  it("is unique", () => {
    expect(uuidv7()).not.toBe(uuidv7());
  });
});
