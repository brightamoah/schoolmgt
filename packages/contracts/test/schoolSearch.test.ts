import { expect, it } from "vitest";
import { readSchoolLookup } from "../src";

it("tells an ID, an address and a short name apart", () => {
  const id = "01a1cd40-1a19-7730-8207-f80ed27bad1d";
  expect(readSchoolLookup(` ${id.toUpperCase()} `)).toEqual({ id });
  expect(readSchoolLookup(" Akoma ")).toEqual({ slug: "akoma" });
  expect(readSchoolLookup("https://Akoma.athena.example/auth/login?x=1")).toEqual({ host: "akoma.athena.example" });
  expect(readSchoolLookup("akoma.localhost:3000")).toEqual({ host: "akoma.localhost" });
});
