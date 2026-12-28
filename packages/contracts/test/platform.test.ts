import { describe, expect, it } from "vitest";
import { schoolHost, schoolSlugSchema, suggestSchoolSlug } from "../src";

describe("school short names", () => {
  it("suggests one from the school's name", () => {
    expect(suggestSchoolSlug("Akoma Learning Centre")).toBe("akoma-learning-centre");
    expect(suggestSchoolSlug("  St. Mary's École  ")).toBe("st-marys-ecole");
    expect(suggestSchoolSlug("!!!")).toBe("");
  });

  it("always suggests a name that fits", () => {
    const long = suggestSchoolSlug("Presbyterian Senior High Technical School Aburi");
    expect(long.length).toBeLessThanOrEqual(40);
    expect(schoolSlugSchema.safeParse(long).success).toBe(true);
  });

  it("tidies what people type", () => {
    expect(schoolSlugSchema.parse(" Ridge ")).toBe("ridge");
  });

  it.each([
    "a",
    "-ridge",
    "ridge-",
    "a--b",
    "a.b",
    "a/b",
    "a_b",
    "école",
    "x".repeat(41),
  ])("refuses %s", (slug) => {
    expect(schoolSlugSchema.safeParse(slug).success).toBe(false);
  });

  it("refuses names the system needs and names another environment would catch", () => {
    for (const slug of [
      "www",
      "admin",
      "ridge-staging",
      "ridge-prod",
      "console",
    ]) {
      expect(schoolSlugSchema.safeParse(slug).success).toBe(false);
    }
  });

  it("builds the address on a shared or an own domain", () => {
    expect(schoolHost("akoma", "-athena-staging.kayanest.app")).toBe("akoma-athena-staging.kayanest.app");
    expect(schoolHost("akoma", ".athena.example")).toBe("akoma.athena.example");
  });
});
