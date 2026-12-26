import { describe, expect, it } from "vitest";
import { logoObjectKey, newLogoRef, readLogoRef } from "../src/utils/logo";

const TENANT = "01a1cd40-2916-72f2-8da1-09568b5eeeaa";
const OTHER = "01a1cd40-2916-72f2-8da1-09568b5eeebb";

describe("logo files", () => {
  it("gives every upload a new reference inside the tenant's folder", () => {
    const ref = newLogoRef(TENANT, "image/webp");
    expect(readLogoRef(ref)).toBe(ref);
    expect(newLogoRef(TENANT, "image/webp")).not.toBe(ref);
    expect(logoObjectKey(ref, TENANT)).toMatch(new RegExp(`^tenants/${TENANT}/branding/.+\\.webp$`));
  });

  it("never resolves another tenant's file or an old embedded image", () => {
    expect(logoObjectKey(newLogoRef(OTHER, "image/png"), TENANT)).toBeNull();
    expect(logoObjectKey("data:image/png;base64,iVBORw0KGgo=", TENANT)).toBeNull();
    expect(logoObjectKey(null, TENANT)).toBeNull();
  });
});
