/** Time-based one-time passwords (RFC 6238): SHA-1, 30-second steps, six digits. */

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;
const SECRET_BYTES = 20;

export function createTotpSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(SECRET_BYTES));
  // 20 bytes are exactly 32 base32 characters, so no padding is needed.
  let bits = "";
  for (const byte of bytes) bits += byte.toString(2).padStart(8, "0");
  return (bits.match(/.{5}/g) ?? []).map(chunk => BASE32[Number.parseInt(chunk, 2)]).join("");
}

function decodeBase32(secret: string): Uint8Array<ArrayBuffer> {
  let bits = "";
  for (const character of secret) bits += BASE32.indexOf(character).toString(2).padStart(5, "0");
  return Uint8Array.from(bits.match(/.{8}/g) ?? [], byte => Number.parseInt(byte, 2));
}

export async function totpCode(secret: string, step: number): Promise<string> {
  const key = await crypto.subtle.importKey("raw", decodeBase32(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const counter = new DataView(new ArrayBuffer(8));
  counter.setBigUint64(0, BigInt(step));
  const digest = new DataView(await crypto.subtle.sign("HMAC", key, counter.buffer));
  const offset = digest.getUint8(digest.byteLength - 1) & 0x0F;
  return String((digest.getUint32(offset) & 0x7FFFFFFF) % 1_000_000).padStart(6, "0");
}

/** The step a code belongs to: now, or one either side for a slow or fast clock. */
export async function matchingTotpStep(secret: string, code: string, now: number = Date.now()): Promise<number | null> {
  const current = Math.floor(now / 1000 / STEP_SECONDS);
  let match: number | null = null;
  for (const step of [current - 1, current, current + 1]) {
    if (await totpCode(secret, step) === code) match = step;
  }
  return match;
}

/** What the QR code holds. */
export function totpUri(secret: string, account: string, issuer: string): string {
  const query = new URLSearchParams({ secret, issuer });
  // Authenticator apps read `+` as a plus sign.
  return `otpauth://totp/${encodeURIComponent(`${issuer}:${account}`)}?${query.toString().replaceAll("+", "%20")}`;
}
