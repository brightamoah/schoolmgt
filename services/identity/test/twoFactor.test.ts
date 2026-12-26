import { describe, expect, it } from "vitest";
import { auditRange, startOfDay } from "../src/utils/audit";
import { createTotpSecret, matchingTotpStep, totpCode, totpUri } from "../src/utils/totp";

/** "12345678901234567890" from RFC 6238, appendix B, in base32. */
const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("one-time passwords", () => {
  it.each([
    [59, "287082"],
    [1_111_111_109, "081804"],
    [1_234_567_890, "005924"],
    [20_000_000_000, "353130"],
  ])("matches the RFC 6238 code at %i seconds", async (seconds, code) => {
    expect(await totpCode(RFC_SECRET, Math.floor(seconds / 30))).toBe(code);
  });

  it("accepts one step either side and nothing further", async () => {
    const now = 1_800_000_000_000;
    const step = now / 30_000;
    for (const offset of [-1, 0, 1]) {
      expect(await matchingTotpStep(RFC_SECRET, await totpCode(RFC_SECRET, step + offset), now)).toBe(step + offset);
    }
    expect(await matchingTotpStep(RFC_SECRET, await totpCode(RFC_SECRET, step - 2), now)).toBeNull();
    expect(await matchingTotpStep(RFC_SECRET, await totpCode(RFC_SECRET, step + 2), now)).toBeNull();
  });

  it("creates a new 160-bit secret each time and a link apps can read", () => {
    const secret = createTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(createTotpSecret()).not.toBe(secret);
    expect(totpUri(secret, "a@b.org", "Akoma School")).toBe(`otpauth://totp/Akoma%20School%3Aa%40b.org?secret=${secret}&issuer=Akoma%20School`);
  });
});

describe("audit dates", () => {
  it("starts a day in the school's own time zone", () => {
    expect(startOfDay("2026-12-24", "Africa/Accra").toISOString()).toBe("2026-12-24T00:00:00.000Z");
    expect(startOfDay("2026-12-24", "Africa/Lagos").toISOString()).toBe("2026-12-23T23:00:00.000Z");
    expect(startOfDay("2026-07-01", "America/New_York").toISOString()).toBe("2026-07-01T04:00:00.000Z");
    // The clocks change that night in London.
    expect(startOfDay("2026-03-29", "Europe/London").toISOString()).toBe("2026-03-29T00:00:00.000Z");
    expect(startOfDay("2026-03-30", "Europe/London").toISOString()).toBe("2026-03-29T23:00:00.000Z");
  });

  it("includes the last day", () => {
    expect(auditRange({ from: "2026-12-01", to: "2026-12-24", time_zone: "UTC" })).toEqual({
      from: new Date("2026-12-01T00:00:00Z"),
      before: new Date("2026-12-25T00:00:00Z"),
    });
  });
});
