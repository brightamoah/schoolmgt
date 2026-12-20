import { describe, expect, it } from "vitest";
import {
  createHealthResponse,
  emailSchema,
  healthResponseSchema,
  idSchema,
  mailSettingsInputSchema,
  moneySchema,
  tenantContextSchema,
} from "../src/index";

const UUID_V7 = "0192f4c1-7a2e-7c3b-9f10-2d6a8e4b1c55";

describe("contracts", () => {
  it("creates a valid health response", () => {
    const response = createHealthResponse("gateway", "0.1.0");
    expect(healthResponseSchema.parse(response)).toEqual(response);
  });

  it("rejects malformed tenant contexts", () => {
    expect(() => tenantContextSchema.parse({ tenant_id: "not-a-uuid" })).toThrow();
  });

  it("accepts UUIDv7 identifiers and rejects UUIDv4", () => {
    expect(idSchema.parse(UUID_V7)).toBe(UUID_V7);
    expect(() => idSchema.parse(crypto.randomUUID())).toThrow();
  });

  it("keeps money as a decimal string", () => {
    expect(moneySchema.parse({ amount: "1250.00", currency: "GHS" })).toEqual({
      amount: "1250.00",
      currency: "GHS",
    });
    expect(() => moneySchema.parse({ amount: 1250, currency: "GHS" })).toThrow();
  });
});

describe("input normalisation", () => {
  it("trims and lower-cases emails before validating", () => {
    expect(emailSchema.parse("  Admin@Akoma.Localhost ")).toBe("admin@akoma.localhost");
    expect(() => emailSchema.parse("not-an-email")).toThrow();
  });

  it("derives the SMTP TLS mode from the port and rejects internal hosts", () => {
    const base = {
      username: "mailer",
      password: "secret",
      from_name: "Akoma",
      from_email: "noreply@akoma.org",
    };
    expect(mailSettingsInputSchema.parse({ ...base, host: "smtp.akoma.org", port: 587 }).secure).toBe(false);
    expect(mailSettingsInputSchema.parse({ ...base, host: "smtp.akoma.org", port: 465 }).secure).toBe(true);
    expect(() => mailSettingsInputSchema.parse({
      ...base,
      host: "smtp.akoma.org",
      port: 587,
      secure: true,
    })).toThrow();
    expect(() => mailSettingsInputSchema.parse({ ...base, host: "127.0.0.1", port: 587 })).toThrow();
    expect(() => mailSettingsInputSchema.parse({ ...base, host: "db.internal", port: 587 })).toThrow();
    expect(() => mailSettingsInputSchema.parse({ ...base, host: "smtp.akoma.org", port: 25 })).toThrow();
  });
});
