const encoder = new TextEncoder();
const decoder = new TextDecoder();

const LEGACY_VERSION = "v1";
const FORMAT_VERSION = "v2";
const IV_BYTES = 12;
const HKDF_SALT = encoder.encode("athena:secret-encryption:v2");

/** Encryption keys by version. The highest version encrypts; any listed version may decrypt. */
export type SecretKeyring = Readonly<Record<number, string>>;

export type EncryptSecretOptions = {
  keyring: SecretKeyring;
  /** Associated data that binds the ciphertext to its owner, for example a tenant id. */
  context: string;
};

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

function toBase64Url(bytes: Uint8Array): string {
  return toBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Derive an AES-256-GCM key from operator key material with HKDF-SHA256. */
async function deriveKey(keyMaterial: string, version: number) {
  const base = await crypto.subtle.importKey("raw", encoder.encode(keyMaterial), "HKDF", false, [
    "deriveKey",
  ]);

  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: HKDF_SALT,
      info: encoder.encode(`athena:aes-256-gcm:key-v${version}`),
    },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Legacy v1 key: SHA-256 of the key material. Decrypt-only, for values written before v2. */
async function legacyKey(keyMaterial: string) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(keyMaterial));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["decrypt"]);
}

/** The version used for new ciphertexts: the highest configured key version. */
export function currentKeyVersion(keyring: SecretKeyring): number {
  const versions = Object.keys(keyring).map(Number).filter(Number.isInteger);
  if (versions.length === 0) throw new Error("The secret keyring is empty.");
  return Math.max(...versions);
}

/**
 * Encrypt a secret (for example an SMTP password) with AES-256-GCM.
 * Format: v2.<key-version>.<iv-base64>.<ciphertext-base64>; `context` is authenticated as AAD.
 */
export async function encryptSecret(
  plaintext: string,
  { keyring, context }: EncryptSecretOptions,
): Promise<{ ciphertext: string; keyVersion: number }> {
  const keyVersion = currentKeyVersion(keyring);
  const material = keyring[keyVersion];
  if (!material) throw new Error(`Encryption key version ${keyVersion} is not configured.`);

  const key = await deriveKey(material, keyVersion);
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: encoder.encode(context),
    },
    key,
    encoder.encode(plaintext),
  );

  return {
    ciphertext: [
      FORMAT_VERSION,
      String(keyVersion),
      toBase64(iv),
      toBase64(new Uint8Array(encrypted)),
    ].join("."),
    keyVersion,
  };
}

export async function decryptSecret(
  payload: string,
  { keyring, context }: EncryptSecretOptions,
): Promise<string> {
  const parts = payload.split(".");

  if (parts[0] === LEGACY_VERSION && parts.length === 3) {
    // v1 had no key version or AAD; it was always written with the version-1 key.
    const material = keyring[1];
    if (!material) throw new Error("Encryption key version 1 is not configured.");
    const plaintext = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: fromBase64(parts[1] ?? ""),
      },
      await legacyKey(material),
      fromBase64(parts[2] ?? ""),
    );
    return decoder.decode(plaintext);
  }

  if (parts[0] !== FORMAT_VERSION || parts.length !== 4) {
    throw new Error("Unsupported encrypted secret format.");
  }

  const keyVersion = Number(parts[1]);
  const material = keyring[keyVersion];
  if (!Number.isInteger(keyVersion) || !material) {
    throw new Error(`Encryption key version ${parts[1]} is not configured.`);
  }

  const plaintext = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: fromBase64(parts[2] ?? ""),
      additionalData: encoder.encode(context),
    },
    await deriveKey(material, keyVersion),
    fromBase64(parts[3] ?? ""),
  );

  return decoder.decode(plaintext);
}

/** Generate a URL-safe opaque token suitable for email links. */
export function createOpaqueToken(byteLength = 32): string {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
  return toBase64Url(bytes);
}

/** Hash an opaque token for storage. Only the hash is persisted. */
export async function hashOpaqueToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(token));
  return Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}
