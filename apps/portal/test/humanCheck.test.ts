import type { RequestEvent } from "nuxt/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requireHumanCheck } from "../server/utils/humanCheck";

const config = vi.hoisted(() => ({
  turnstileSecretKey: "",
  public: { turnstileSiteKey: "" },
}));
vi.mock("nuxt/server", () => ({
  useRuntimeConfig: () => config,
  getRequestHeader: (event: { token?: string }) => event.token,
  createError: (input: { statusText: string }) => Object.assign(new Error(input.statusText), input),
}));

const HOST = "akoma-athena-staging.kayanest.app";
function request(token?: string) {
  return ({
    token,
    url: new URL(`https://${HOST}/api/auth/signup`),
  }) as unknown as RequestEvent;
}
const ask = vi.fn<typeof fetch>();
const answers = (body: unknown, status = 200) => ask.mockResolvedValue(Response.json(body, { status }));
const refused = { status: 403, statusText: "HUMAN_CHECK_FAILED" };

beforeEach(() => {
  config.turnstileSecretKey = "secret";
  config.public.turnstileSiteKey = "site";
  vi.stubGlobal("fetch", ask.mockReset());
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("human check", () => {
  it("is off until both keys are set", async () => {
    config.public.turnstileSiteKey = "";
    await expect(requireHumanCheck(request(), "signup")).resolves.toBeUndefined();
    config.public.turnstileSiteKey = "site";
    config.turnstileSecretKey = "";
    await expect(requireHumanCheck(request(), "signup")).resolves.toBeUndefined();
    expect(ask).not.toHaveBeenCalled();
  });

  it("accepts a token made for this form on this address", async () => {
    answers({ success: true, action: "signup", hostname: HOST });
    await expect(requireHumanCheck(request("token"), "signup")).resolves.toBeUndefined();
    expect(JSON.parse(String(ask.mock.calls[0]?.[1]?.body))).toEqual({ secret: "secret", response: "token" });
  });

  it("refuses a missing or oversized token without asking Cloudflare", async () => {
    await expect(requireHumanCheck(request(), "signup")).rejects.toMatchObject(refused);
    await expect(requireHumanCheck(request("x".repeat(2049)), "signup")).rejects.toMatchObject(refused);
    expect(ask).not.toHaveBeenCalled();
  });

  it.each([
    [
      "a used token",
      {
        "success": false,
        "error-codes": ["timeout-or-duplicate"],
      },
    ],
    [
      "another form",
      { success: true, action: "application", hostname: HOST },
    ],
    [
      "another address",
      { success: true, action: "signup", hostname: "evil.example" },
    ],
    [
      "Cloudflare's test keys",
      { success: true, hostname: "example.com" },
    ],
  ])("refuses %s", async (_name, body) => {
    answers(body);
    await expect(requireHumanCheck(request("token"), "signup")).rejects.toMatchObject(refused);
  });

  it("refuses when Cloudflare fails or cannot be reached", async () => {
    answers({ success: true, action: "signup", hostname: HOST }, 500);
    await expect(requireHumanCheck(request("token"), "signup")).rejects.toMatchObject(refused);
    ask.mockRejectedValue(new Error("offline"));
    await expect(requireHumanCheck(request("token"), "signup")).rejects.toMatchObject(refused);
  });
});
