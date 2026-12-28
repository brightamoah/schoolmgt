import { operatorSessionStartedResponseSchema, operatorVerifyRequestSchema } from "@athena/contracts";
import { withConsole } from "@athena/database";
import { hashOpaqueToken } from "@athena/platform";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import {
  confirmOperatorTotp,
  consumeOperatorToken,
  countOperatorCodeAttempts,
  createOperatorSession,
  findOperatorById,
  useOperatorChallengeAttempt,
} from "../../../../../queries/platform/operators";
import {
  CONSOLE_SESSION_TTL_MS,
  newOperatorRecoveryCodes,
  recordConsoleEvent,
  spendOperatorCode,
  toOperator,
} from "../../../../../utils/console";
import { getDatabase } from "../../../../../utils/db";
import { getClientContext } from "../../../../../utils/requestContext";
import { twoFactorErrors } from "../../../../../utils/twoFactor";

const MAX_ATTEMPTS_PER_CHALLENGE = 5;
const MAX_ATTEMPTS_PER_HOUR = 15;

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "Finish signing in to the owner console with a code",
    description: "The first code also confirms the authenticator app; the answer then holds the recovery codes.",
    operationId: "consoleVerify",
    responses: {
      200: { description: "Signed in" },
      400: { description: "CODE_INVALID" },
      401: { description: "CHALLENGE_INVALID" },
      429: { description: "TOO_MANY_CODES" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, operatorVerifyRequestSchema.parse);
  const tokenHash = await hashOpaqueToken(input.challenge);

  // Failures are returned, not thrown: throwing would roll back the counted attempt.
  const result = await withConsole(getDatabase(event), async (tx) => {
    const operatorId = await useOperatorChallengeAttempt(tx, tokenHash, MAX_ATTEMPTS_PER_CHALLENGE);
    const operator = operatorId && await findOperatorById(tx, operatorId);
    if (!operator) return { error: "challenge" as const };

    const attempts = await countOperatorCodeAttempts(tx, operator.id, new Date(Date.now() - 60 * 60 * 1000));
    if (attempts > MAX_ATTEMPTS_PER_HOUR) return { error: "throttled" as const };

    if (!await spendOperatorCode(tx, operator.id, input.code)) {
      await recordConsoleEvent(event, tx, "code_refused", operator);
      return { error: "code" as const };
    }
    await consumeOperatorToken(tx, tokenHash, "sign_in_challenge");

    let recoveryCodes: string[] | null = null;
    if (!operator.totpConfirmedAt) {
      const codes = await newOperatorRecoveryCodes(operator.id);
      await confirmOperatorTotp(tx, operator.id, codes.hashes);
      recoveryCodes = codes.readable;
    }

    const client = getClientContext(event);
    const sessionId = await createOperatorSession(tx, {
      operatorId: operator.id,
      expiresAt: new Date(Date.now() + CONSOLE_SESSION_TTL_MS),
      ip: client.ip,
      userAgent: client.userAgent,
    });
    await recordConsoleEvent(event, tx, "signed_in", operator);
    return {
      data: {
        operator: toOperator(operator),
        session_id: sessionId,
        recovery_codes: recoveryCodes,
      },
    };
  });

  if (result.error === "code") throw twoFactorErrors.invalidCode();
  if (result.error === "throttled") {
    throw new HTTPError({
      status: 429,
      statusText: "TOO_MANY_CODES",
      message: "Too many wrong codes. Wait an hour and try again.",
    });
  }
  if (result.error === "challenge") {
    throw new HTTPError({
      status: 401,
      statusText: "CHALLENGE_INVALID",
      message: "This sign-in has expired. Enter your password again.",
    });
  }
  return operatorSessionStartedResponseSchema.parse({ data: result.data });
});
