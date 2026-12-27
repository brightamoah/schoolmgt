import { describe, expect, it } from "vitest";
import { countryCodes, countryItems, currencyFlag, currencyItems, examSuggestions, findPickerItems, mergeSuggestions, placeWords } from "../app/utils/places";

describe("countries", () => {
  const items = countryItems("en");
  it("finds one by name and puts an exact code first", () => {
    expect(findPickerItems(items, "gh")[0]).toMatchObject({ value: "GH", label: "Ghana", icon: "i-circle-flags-gh" });
    expect(findPickerItems(items, "cote").map(item => item.value)).toContain("CI");
    expect(findPickerItems(items, "zzz")).toEqual([]);
  });
  it("leaves out codes that are not countries", () => {
    expect(countryCodes).toEqual(expect.arrayContaining(["GH", "NG", "KE", "CI", "GB", "US"]));
    for (const code of ["EU", "ZZ", "FX", "SU"]) expect(countryCodes).not.toContain(code);
  });
});

describe("currencies", () => {
  it("shows the flag of the country, and none for shared currencies", () => {
    expect([
      currencyFlag("GHS"),
      currencyFlag("EUR"),
      currencyFlag("XOF"),
    ]).toEqual(["i-circle-flags-gh", "i-circle-flags-eu", "i-lucide-coins"]);
  });
  it("finds one by code, name or country", () => {
    const items = currencyItems("en");
    for (const term of ["ghs", "cedi", "ghana"]) expect(findPickerItems(items, term).map(item => item.value)).toContain("GHS");
  });
});

describe("suggestions", () => {
  it("puts what the school uses first and lists each once", () => {
    expect(mergeSuggestions(["science", null, " ", "Music"], ["Science", "Arts"])).toEqual(["Music", "science", "Arts"]);
  });
  it("starts with the exams of the school's system", () => {
    expect(examSuggestions("british")[0]).toBe("Checkpoint");
    expect(new Set(examSuggestions("ghana")).size).toBe(examSuggestions("ghana").length);
  });
  it("names countries and currencies for the Excel file", () => {
    expect([
      placeWords("countries.GH", "en"),
      placeWords("common.yes", "en"),
    ]).toEqual(["Ghana", undefined]);
    expect(placeWords("currencies.GHS", "en")).toMatch(/^GHS · /);
  });
});
