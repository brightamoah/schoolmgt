import { describe, expect, it } from "vitest";
import { detectImageType, fileObjectKey, newImageRef } from "../src/files";

const TENANT = "01a1cd40-2916-72f2-8da1-09568b5eeeaa";
const OTHER = "01a1cd40-2916-72f2-8da1-09568b5eeebb";

function bytes(...values: number[]) {
  return new Uint8Array([
    ...values,
    ...Array.from<number>({ length: 12 }).fill(0),
  ]);
}

describe("stored images", () => {
  it("recognises images by content, not by name", () => {
    expect(detectImageType(bytes(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A))).toBe("image/png");
    expect(detectImageType(bytes(0xFF, 0xD8, 0xFF))).toBe("image/jpeg");
    expect(detectImageType(new TextEncoder().encode("RIFF0000WEBPVP8 "))).toBe("image/webp");
    expect(detectImageType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(detectImageType(new TextEncoder().encode("RIFF0000WAVEfmt "))).toBeNull();
    expect(detectImageType(new Uint8Array())).toBeNull();
  });

  it("resolves a file only for the tenant it belongs to", () => {
    const ref = newImageRef(TENANT, "learners", "image/webp");
    expect(fileObjectKey(ref, TENANT)).toMatch(new RegExp(`^tenants/${TENANT}/learners/.+\\.webp$`));
    expect(fileObjectKey(ref, OTHER)).toBeNull();
    expect(fileObjectKey(null, TENANT)).toBeNull();
    expect(newImageRef(TENANT, "learners", "image/webp")).not.toBe(ref);
  });
});
