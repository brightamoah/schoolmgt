import { timingSafeEqual } from "./internal";

const ALGORITHM = "PBKDF2";
const HASH = "SHA-256";
/**
 * How much work one password guess costs. Keep exactly one of the two lines active.
 *
 * The Workers Free plan allows 10 ms of CPU per request. One hash takes about 3 ms at 10,000 rounds and
 * about 32 ms at 100,000, which is also the most Cloudflare Workers accept.
 *
 * TODO(production): on the Workers Paid plan, before real people's passwords are stored, comment out the
 * Free line, uncomment the Paid line and redeploy identity. 10,000 rounds make a stolen password hash ten
 * times cheaper to crack. The count is stored in each hash, so existing passwords keep working and are
 * upgraded at the next sign-in.
 */
const ITERATIONS = 10_000; // Workers Free plan (testing only)
// const ITERATIONS = 100_000; // Workers Paid plan (production)
/**
 * Upper bound accepted when verifying stored hashes. Older hashes (210,000 iterations) still verify
 * where the runtime allows it (Node) and are rehashed to ITERATIONS on that login; Workers reject
 * them, so such accounts must sign in once through Node or reset their password.
 */
const MAX_ITERATIONS = 1_000_000;
const SALT_BYTES = 16;
const KEY_BYTES = 32;
const PREFIX = "pbkdf2-sha256";

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function derive(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    ALGORITHM,
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: ALGORITHM,
      hash: HASH,
      salt,
      iterations,
    },
    key,
    KEY_BYTES * 8,
  );
  return new Uint8Array(bits);
}

/**
 * Self-hosted password hashing: PBKDF2-HMAC-SHA256 with a per-password salt.
 * Format: pbkdf2-sha256$<iterations>$<salt-b64>$<hash-b64>
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(salt);
  const derived = await derive(password, salt, ITERATIONS);
  return `${PREFIX}$${ITERATIONS}$${toBase64(salt)}$${toBase64(derived)}`;
}

function bytesToBinary(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return binary;
}

export async function verifyPassword(stored: string, password: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== PREFIX) return false;

  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations <= 0 || iterations > MAX_ITERATIONS) {
    return false;
  }

  try {
    const salt = fromBase64(parts[2] ?? "");
    const expected = fromBase64(parts[3] ?? "");
    const actual = await derive(password, salt, iterations);
    return timingSafeEqual(bytesToBinary(actual), bytesToBinary(expected));
  }
  catch {
    return false;
  }
}

/** True when a stored hash uses older parameters and should be replaced after a successful login. */
export function passwordNeedsRehash(stored: string): boolean {
  const parts = stored.split("$");
  return parts[0] !== PREFIX || Number(parts[1]) !== ITERATIONS;
}

let dummyHash: Promise<string> | undefined;

/**
 * Burn the same work as a real verification. Call it when the account does not exist so response
 * timing does not reveal which email addresses are registered.
 */
export async function verifyPasswordAgainstDummy(password: string): Promise<false> {
  dummyHash ??= hashPassword("athena-dummy-password-for-timing");
  await verifyPassword(await dummyHash, password);
  return false;
}

export const passwordPolicy = {
  minLength: 12,
  maxLength: 128,
  iterations: ITERATIONS,
};
