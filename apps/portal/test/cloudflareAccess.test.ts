import { Buffer } from "node:buffer";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { isAccessTokenValid } from "../server/utils/cloudflareAccess";

const settings = { team: "athena", audience: "console-app" };
const algorithm = {
  name: "RSASSA-PKCS1-v1_5",
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: "SHA-256",
};
let ours: CryptoKeyPair;
let theirs: CryptoKeyPair;

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

async function token(claims: Record<string, unknown> = {}, header: Record<string, unknown> = {}, key = ours) {
  const now = Math.floor(Date.now() / 1000);
  const signed = [
    encode({ alg: "RS256", kid: "key-1", ...header }),
    encode({
      iss: "https://athena.cloudflareaccess.com",
      aud: ["console-app"],
      exp: now + 60,
      ...claims,
    }),
  ].join(".");
  const signature = await crypto.subtle.sign(algorithm.name, key.privateKey, new TextEncoder().encode(signed));
  return `${signed}.${Buffer.from(signature).toString("base64url")}`;
}

beforeAll(async () => {
  ours = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]);
  theirs = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]);
  const key = {
    kid: "key-1",
    ...await crypto.subtle.exportKey("jwk", ours.publicKey),
  };
  vi.stubGlobal("fetch", async () => Response.json({
    keys: [key],
  }));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.useRealTimers());

describe("cloudflare access tokens", () => {
  it("accepts one signed by the team for the console", async () => {
    expect(await isAccessTokenValid(await token(), settings)).toBe(true);
  });

  it("refuses everything else", async () => {
    const now = Math.floor(Date.now() / 1000);
    const refused = [
      undefined,
      "",
      "not.a.token",
      await token({
        aud: ["another-app"],
      }),
      await token({ iss: "https://other.cloudflareaccess.com" }),
      await token({ exp: now - 120 }),
      await token({ nbf: now + 120 }),
      await token({}, { alg: "none" }),
      await token({}, { kid: "unknown" }),
      await token({}, {}, theirs),
    ];
    for (const value of refused) expect(await isAccessTokenValid(value, settings)).toBe(false);
  });

  it("stays closed while only one setting is there", async () => {
    expect(await isAccessTokenValid(await token(), { team: "athena", audience: "" })).toBe(false);
    expect(await isAccessTokenValid(await token(), { team: "", audience: "console-app" })).toBe(false);
  });
});
