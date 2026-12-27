import type { DbClient } from "@athena/database";
import { hashOpaqueToken } from "@athena/platform";
import { HTTPError } from "nitro";
import { clearSignInFailures, countSignInFailure, findSignInPause } from "../queries/identity/signInAttempts";

const attemptKey = (email: string) => hashOpaqueToken(`sign-in:${email.trim().toLowerCase()}`);

export function signInPaused(until: Date) {
  const minutes = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60_000));
  return new HTTPError({
    status: 429,
    statusText: "SIGN_IN_PAUSED",
    message: `Too many wrong passwords. Try again in ${minutes} min, or reset your password.`,
    data: {
      params: {
        minutes: String(minutes),
      },
    },
  });
}

/** Refuses before the password is checked, whether or not the address has an account. */
export async function requireSignInAllowed(db: DbClient, email: string) {
  const until = await findSignInPause(db, await attemptKey(email));
  if (until) throw signInPaused(until);
}

/** Returns until when signing in is paused, when this wrong password was one too many. */
export async function countWrongPassword(db: DbClient, email: string) {
  return countSignInFailure(db, await attemptKey(email));
}

export async function forgetWrongPasswords(db: DbClient, email: string) {
  await clearSignInFailures(db, await attemptKey(email));
}
