import { describe, expect, it } from "vitest";
import {
  createHealthResponse,
  emailSchema,
  healthResponseSchema,
  idSchema,
  logoRefSchema,
  mailSettingsInputSchema,
  moneySchema,
  tenantContextSchema,
  themeNeutralColorSchema,
  themePrimaryColorSchema,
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

  it("accepts Athena and Nuxt UI theme colors and rejects arbitrary values", () => {
    expect(themePrimaryColorSchema.parse("brand")).toBe("brand");
    expect(themePrimaryColorSchema.parse("emerald")).toBe("emerald");
    expect(themePrimaryColorSchema.parse("indigo")).toBe("indigo");
    expect(() => themePrimaryColorSchema.parse("#059669")).toThrow();
    expect(() => themePrimaryColorSchema.parse("neon-pink")).toThrow();

    expect(themeNeutralColorSchema.parse("zinc")).toBe("zinc");
    expect(themeNeutralColorSchema.parse("slate")).toBe("slate");
    expect(themeNeutralColorSchema.parse("stone")).toBe("stone");
    expect(themeNeutralColorSchema.parse("mauve")).toBe("mauve");
    expect(themeNeutralColorSchema.parse("mist")).toBe("mist");
    expect(themeNeutralColorSchema.parse("taupe")).toBe("taupe");
    expect(themeNeutralColorSchema.parse("olive")).toBe("olive");
    expect(() => themeNeutralColorSchema.parse("warm-gray")).toThrow();
  });

  it("stores a logo only as a reference into the private bucket", () => {
    const ref = "r2://files/tenants/01a1cd40-2916-72f2-8da1-09568b5eeeaa/branding/01a1cd40-2916-72f2-8da1-09568b5eeeab.webp";
    expect(logoRefSchema.parse(ref)).toBe(ref);
    for (const bad of [
      "data:image/png;base64,iVBORw0KGgo=",
      "https://cdn.akoma.edu/logo.png",
      "javascript:alert(1)",
      ref.replace("branding", "branding/.."),
      ref.replace(".webp", ".svg"),
    ]) {
      expect(() => logoRefSchema.parse(bad)).toThrow();
    }
  });
});
