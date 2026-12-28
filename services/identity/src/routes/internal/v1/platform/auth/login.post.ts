import type { OperatorChallenge } from "@athena/contracts";
import { operatorLoginRequestSchema } from "@athena/contracts";
import { withConsole } from "@athena/database";
import { createOpaqueToken, hashOpaqueToken, verifyPassword, verifyPasswordAgainstDummy } from "@athena/platform";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { createOperatorToken, findOperatorByEmail, saveOperatorTotpSecret } from "../../../../../queries/platform/operators";
import { encryptOperatorSecret, recordConsoleEvent } from "../../../../../utils/console";
import { getDatabase } from "../../../../../utils/db";
import { countWrongPassword, forgetWrongPasswords, requireSignInAllowed, signInPaused } from "../../../../../utils/signInPause";
import { createTotpSecret, totpUri } from "../../../../../utils/totp";

const CHALLENGE_TTL_MS = 10 * 60 * 1000;

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "First step of signing in to the owner console",
    description: "Never signs in by itself: a code from the authenticator app follows, and is set up the first time.",
    operationId: "consoleLogin",
    responses: {
      200: { description: "The password was right" },
      401: { description: "INVALID_CREDENTIALS" },
      429: { description: "SIGN_IN_PAUSED" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: OperatorChallenge }> => {
  const input = await readValidatedBody(event, operatorLoginRequestSchema.parse);
  const db = getDatabase(event);
  const pauseKey = `console:${input.email}`;
  await requireSignInAllowed(db, pauseKey);

  const operator = await withConsole(db, tx => findOperatorByEmail(tx, input.email));
  // An unknown address, or one without a password yet, takes just as long.
  const valid = operator?.passwordHash
    ? await verifyPassword(operator.passwordHash, input.password)
    : await verifyPasswordAgainstDummy(input.password);

  if (!operator || !valid) {
    const pausedUntil = await countWrongPassword(db, pauseKey);
    await withConsole(db, tx => recordConsoleEvent(event, tx, "sign_in_refused", operator, input.email));
    throw pausedUntil
      ? signInPaused(pausedUntil)
      : new HTTPError({ status: 401, statusText: "INVALID_CREDENTIALS", message: "Invalid email or password." });
  }
  await forgetWrongPasswords(db, pauseKey);

  const challenge = createOpaqueToken();
  const tokenHash = await hashOpaqueToken(challenge);
  const secret = createTotpSecret();
  const ciphertext = operator.totpConfirmedAt
    ? null
    : await encryptOperatorSecret(operator.id, secret);

  const settingUp = await withConsole(db, async (tx) => {
    await createOperatorToken(tx, {
      operatorId: operator.id,
      purpose: "sign_in_challenge",
      tokenHash,
      expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
    });
    return ciphertext !== null && saveOperatorTotpSecret(tx, operator.id, ciphertext);
  });

  return {
    data: {
      challenge,
      setup: settingUp
        ? {
            secret,
            uri: totpUri(secret, operator.email, "Athena Console"),
          }
        : null,
    },
  };
});
