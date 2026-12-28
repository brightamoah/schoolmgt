import { describe, expect, it } from "vitest";
import { whoPays } from "../src/utils/reminders";

function link(email: string | null, isFeePayer = false, isPrimary = false) {
  return {
    isFeePayer,
    isPrimary,
    guardian: { email },
  };
}
const emails = (links: ReturnType<typeof link>[]) => whoPays(links).map(item => item.guardian.email);

describe("who gets mail about fees", () => {
  it("prefers everyone who pays, then the primary contact, then anyone", () => {
    expect(emails([
      link("a@x.localhost", true),
      link("b@x.localhost", true),
      link("c@x.localhost", false, true),
    ])).toEqual(["a@x.localhost", "b@x.localhost"]);
    expect(emails([
      link("a@x.localhost"),
      link("c@x.localhost", false, true),
    ])).toEqual(["c@x.localhost"]);
    expect(emails([
      link("a@x.localhost"),
    ])).toEqual(["a@x.localhost"]);
  });

  it("passes over a payer without an address", () => {
    expect(emails([
      link(null, true),
      link("c@x.localhost", false, true),
    ])).toEqual(["c@x.localhost"]);
    expect(emails([
      link(null, true),
    ])).toEqual([]);
  });

  it("writes to a shared address once", () => {
    expect(emails([
      link("a@x.localhost", true),
      link("A@x.localhost", true),
    ])).toHaveLength(1);
  });
});
