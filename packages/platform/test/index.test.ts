import { pbkdf2Sync, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "../src/crypto";
import { isProblemError, notFound, ProblemError } from "../src/errors";
import { securityHeaders } from "../src/http";
import { isValidInternalToken } from "../src/internal";
import { hashPassword, passwordNeedsRehash, verifyPassword } from "../src/password";

describe("platform errors", () => {
  it("maps to problem details", () => {
    const error = new ProblemError("Validation failed", {
      status: 422,
      code: "VALIDATION_FAILED",
      detail: "One or more fields are invalid.",
    });

    expect(error.toProblem("trace-1")).toMatchObject({
      status: 422,
      code: "VALIDATION_FAILED",
      trace_id: "trace-1",
    });
  });

  it("recognizes problem errors", () => {
    expect(isProblemError(notFound("Student"))).toBe(true);
    expect(isProblemError(new Error("nope"))).toBe(false);
  });
});

describe("security headers", () => {
  it("includes baseline protections", () => {
    expect(securityHeaders()).toMatchObject({
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
    });
  });
});

describe("password hashing", () => {
  it("verifies the correct password and rejects a wrong one", async () => {
    const hash = await hashPassword("ChangeMe123!");
    expect(hash.startsWith("pbkdf2-sha256$")).toBe(true);
    expect(await verifyPassword(hash, "ChangeMe123!")).toBe(true);
    expect(await verifyPassword(hash, "WrongPassword123!")).toBe(false);
  });
});

describe("password parameters", () => {
  it.each([10_000, 100_000])("accepts a password saved with %i rounds, so the count can be switched", async (rounds) => {
    const salt = randomBytes(16);
    const key = pbkdf2Sync("ChangeMe123!", salt, rounds, 32, "sha256");
    const stored = `pbkdf2-sha256$${rounds}$${salt.toString("base64")}$${key.toString("base64")}`;
    const current = Number((await hashPassword("ChangeMe123!")).split("$")[1]);

    expect(await verifyPassword(stored, "ChangeMe123!")).toBe(true);
    expect(await verifyPassword(stored, "WrongPassword123!")).toBe(false);
    expect(passwordNeedsRehash(stored)).toBe(rounds !== current);
  });

  it("stays within the Workers PBKDF2 limit", async () => {
    const hash = await hashPassword("ChangeMe123!");
    expect(Number(hash.split("$")[1])).toBeLessThanOrEqual(100_000);
    expect(passwordNeedsRehash(hash)).toBe(false);
    expect(passwordNeedsRehash("pbkdf2-sha256$210000$abc$def")).toBe(true);
  });

  it("rejects hashes with absurd iteration counts", async () => {
    expect(await verifyPassword("pbkdf2-sha256$5000000$AAAA$AAAA", "x")).toBe(false);
  });
});

describe("secret encryption", () => {
  const keyring = { 1: "first-key-material-with-enough-entropy", 2: "second-key-material-with-enough-entropy" };

  it("round-trips with the current key and records the version", async () => {
    const { ciphertext, keyVersion } = await encryptSecret("smtp-pass", { keyring, context: "tenant-a" });
    expect(keyVersion).toBe(2);
    expect(ciphertext.startsWith("v2.2.")).toBe(true);
    expect(await decryptSecret(ciphertext, { keyring, context: "tenant-a" })).toBe("smtp-pass");
  });

  it("refuses a ciphertext moved to another tenant", async () => {
    const { ciphertext } = await encryptSecret("smtp-pass", { keyring, context: "tenant-a" });
    await expect(decryptSecret(ciphertext, { keyring, context: "tenant-b" })).rejects.toThrow();
  });

  it("decrypts with a retired key that is still in the keyring", async () => {
    const { ciphertext } = await encryptSecret("smtp-pass", {
      keyring: { 1: keyring[1] },
      context: "t",
    });
    expect(await decryptSecret(ciphertext, { keyring, context: "t" })).toBe("smtp-pass");
  });
});

describe("internal token", () => {
  it("accepts only the configured token", () => {
    const expected = "a".repeat(40);
    expect(isValidInternalToken(expected, expected)).toBe(true);
    expect(isValidInternalToken(`${expected}b`, expected)).toBe(false);
    expect(isValidInternalToken(undefined, expected)).toBe(false);
    expect(isValidInternalToken("short", "short")).toBe(false);
  });
});
