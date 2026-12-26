import { expect, it } from "vitest";
import { schoolSlugFrom } from "../app/utils/schoolAddress";

it("finds the short name in a name or a whole address", () => {
  const suffix = "-athena-staging.kayanest.app";
  expect(schoolSlugFrom(" Akoma ", suffix)).toBe("akoma");
  expect(schoolSlugFrom("https://akoma-athena-staging.kayanest.app/auth/login?x=1", suffix)).toBe("akoma");
  expect(schoolSlugFrom("akoma.localhost:3000", ".localhost")).toBe("akoma");
});

it("never leads to another site", () => {
  for (const typed of [
    "",
    "evil.example",
    "a@evil.example",
    "akoma learning",
    "//evil.example",
  ]) {
    expect(schoolSlugFrom(typed, ".athena.example")).toBeNull();
  }
});
