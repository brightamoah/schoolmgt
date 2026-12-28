import type { DbClient } from "@athena/database";
import { decryptSecret, encryptSecret, hashOpaqueToken } from "@athena/platform";
import { HTTPError } from "nitro";
import { useRuntimeConfig } from "nitro/runtime-config";
import {
  lockTwoFactor,
  replaceRecoveryCodes,
  useRecoveryCode,
  useTwoFactorStep,
} from "../queries/identity/twoFactor";
import { matchingTotpStep } from "./totp";

/** No letters or digits that look alike. */
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const RECOVERY_CODE_COUNT = 10;
const RECOVERY_CODE_LENGTH = 10;

export const twoFactorErrors = {
  invalidCode: () => new HTTPError({
    status: 400,
    statusText: "CODE_INVALID",
    message: "That code is not right. Check the time on your phone and try the next code.",
  }),
  wrongPassword: () => new HTTPError({
    status: 400,
    statusText: "CURRENT_PASSWORD_INVALID",
    message: "The current password is incorrect.",
  }),
  required: () => new HTTPError({
    status: 409,
    statusText: "TWO_FACTOR_REQUIRED",
    message: "Your school requires two-step sign-in, so it cannot be turned off.",
  }),
  alreadyOn: () => new HTTPError({
    status: 409,
    statusText: "TWO_FACTOR_ON",
    message: "Two-step sign-in is already on.",
  }),
  notOn: () => new HTTPError({
    status: 409,
    statusText: "TWO_FACTOR_OFF",
    message: "Two-step sign-in is not on for this account.",
  }),
};

function encryptionKey(): string | null {
  const key = String(useRuntimeConfig()["twoFactorEncryptionKey"] ?? "");
  return key.length >= 32
    ? key
    : null;
}

export function isTwoFactorAvailable(): boolean {
  return encryptionKey() !== null;
}

/** `context` binds the ciphertext to its owner, so a copied row cannot be read for somebody else. */
export function secretOptions(context: string) {
  const key = encryptionKey();
  if (!key) {
    // Fails closed: an account with two-step sign-in cannot fall back to its password alone.
    throw new HTTPError({
      status: 503,
      statusText: "TWO_FACTOR_UNAVAILABLE",
      message: "Two-step sign-in is not set up on this server.",
    });
  }
  return {
    keyring: { 1: key },
    context,
  };
}

const userContext = (userId: string) => secretOptions(`identity.two_factor:${userId}`);

export async function encryptTotpSecret(userId: string, secret: string): Promise<string> {
  return (await encryptSecret(secret, userContext(userId))).ciphertext;
}

function hashRecoveryCode(userId: string, code: string): Promise<string> {
  return hashOpaqueToken(`${userId}:${code}`);
}

/** Checks and spends a code from the app, or a recovery code. Needs `setUserContext`. */
export async function spendSignInCode(
  tx: DbClient,
  userId: string,
  code: string,
  options: { confirmed: boolean } = { confirmed: true },
): Promise<boolean> {
  const row = await lockTwoFactor(tx, userId);
  if (!row || (row.confirmedAt !== null) !== options.confirmed) return false;

  if (code.length !== 6) return options.confirmed && useRecoveryCode(tx, userId, await hashRecoveryCode(userId, code));

  const secret = await decryptSecret(row.secretCiphertext, userContext(userId));
  const step = await matchingTotpStep(secret, code);
  return step !== null && useTwoFactorStep(tx, userId, step);
}

/** Ten new codes: `plain` to hash, `readable` to show once. */
export function createRecoveryCodes() {
  const plain = Array.from({ length: RECOVERY_CODE_COUNT }, () =>
    Array.from(
      crypto.getRandomValues(new Uint8Array(RECOVERY_CODE_LENGTH)),
      byte => RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length],
    ).join(""));
  return {
    plain,
    readable: plain.map(code => `${code.slice(0, 5)}-${code.slice(5)}`),
  };
}

/** Replaces the recovery codes and returns the new ones, the only time they can be read. */
export async function issueRecoveryCodes(tx: DbClient, userId: string): Promise<string[]> {
  const { plain, readable } = createRecoveryCodes();
  await replaceRecoveryCodes(tx, userId, await Promise.all(plain.map(code => hashRecoveryCode(userId, code))));
  return readable;
}
