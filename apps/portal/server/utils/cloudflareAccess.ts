import type { AccessKeys } from "@athena/contracts";
import { accessKeysSchema, accessTokenClaimsSchema, accessTokenHeaderSchema } from "@athena/contracts";

const ALGORITHM = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } as const;
const KEYS_TTL_MS = 60 * 60 * 1000;
const RETRY_MS = 60 * 1000;
/** Clocks may differ a little. */
const LEEWAY_S = 30;

type Bytes = Uint8Array<ArrayBuffer>;
type Settings = { team: string; audience: string };

let cached: { team: string; keys: AccessKeys["keys"]; loadedAt: number } | null = null;

function decode(part: string): Bytes {
  return Uint8Array.from(atob(part.replaceAll("-", "+").replaceAll("_", "/")), char => char.charCodeAt(0));
}
function decodeJson(part: string): unknown {
  return JSON.parse(new TextDecoder().decode(decode(part)));
}

async function loadKeys(team: string): Promise<AccessKeys["keys"]> {
  const response = await fetch(`https://${team}.cloudflareaccess.com/cdn-cgi/access/certs`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Cloudflare Access answered ${response.status}`);
  return accessKeysSchema.parse(await response.json()).keys;
}

/** Cloudflare changes its keys every few weeks, so an unknown one loads them again. */
async function findKey(team: string, kid: string) {
  const age = cached?.team === team
    ? Date.now() - cached.loadedAt
    : Infinity;
  const known = cached?.keys.find(key => key.kid === kid);
  if (known && age < KEYS_TTL_MS) return known;
  if (age > RETRY_MS) {
    cached = {
      team,
      keys: await loadKeys(team),
      loadedAt: Date.now(),
    };
  }
  return cached?.keys.find(key => key.kid === kid);
}

/**
 * Whether Cloudflare Access let this request through: the token must be signed by the team's own keys
 * and made for the console's application. Anything unclear is a no.
 */
export async function isAccessTokenValid(token: string | undefined, { team, audience }: Settings): Promise<boolean> {
  if (!token || token.length > 8192 || !audience || !/^[a-z0-9-]+$/.test(team)) return false;
  try {
    const [header, payload, signature, ...rest] = token.split(".");
    if (!header || !payload || !signature || rest.length > 0) return false;

    const { kid } = accessTokenHeaderSchema.parse(decodeJson(header));
    const jwk = await findKey(team, kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e }, ALGORITHM, false, ["verify"]);
    const signed = new TextEncoder().encode(`${header}.${payload}`);
    if (!await crypto.subtle.verify(ALGORITHM, key, decode(signature), signed)) return false;

    const claims = accessTokenClaimsSchema.parse(decodeJson(payload));
    const now = Date.now() / 1000;
    return claims.iss === `https://${team}.cloudflareaccess.com`
      && [claims.aud].flat().includes(audience)
      && claims.exp > now - LEEWAY_S
      && (claims.nbf ?? 0) < now + LEEWAY_S;
  }
  catch (error) {
    console.error("[portal] Cloudflare Access token could not be checked", error);
    return false;
  }
}
