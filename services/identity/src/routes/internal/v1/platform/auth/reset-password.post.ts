import { okResponseSchema, operatorResetPasswordRequestSchema } from "@athena/contracts";
import { withConsole } from "@athena/database";
import { hashOpaqueToken, hashPassword } from "@athena/platform";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import {
  consumeOperatorToken,
  deleteOperatorSessions,
  findOperatorById,
  setOperatorPassword,
  spendOperatorTokens,
} from "../../../../../queries/platform/operators";
import { recordConsoleEvent } from "../../../../../utils/console";
import { getDatabase } from "../../../../../utils/db";
import { forgetWrongPasswords } from "../../../../../utils/signInPause";

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "Choose a console password with the emailed link",
    description: "Ends every open session. The authenticator app stays as it is, so the link alone signs nobody in.",
    operationId: "consoleResetPassword",
    responses: {
      200: { description: "Saved" },
      400: { description: "TOKEN_INVALID" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, operatorResetPasswordRequestSchema.parse);
  const db = getDatabase(event);
  const tokenHash = await hashOpaqueToken(input.token);
  const passwordHash = await hashPassword(input.password);

  const operator = await withConsole(db, async (tx) => {
    const operatorId = await consumeOperatorToken(tx, tokenHash, "password");
    const found = operatorId && await findOperatorById(tx, operatorId);
    if (!found) return null;
    await setOperatorPassword(tx, found.id, passwordHash);
    await spendOperatorTokens(tx, found.id, "sign_in_challenge");
    await deleteOperatorSessions(tx, found.id);
    await recordConsoleEvent(event, tx, "password_set", found);
    return found;
  });
  if (!operator) {
    throw new HTTPError({
      status: 400,
      statusText: "TOKEN_INVALID",
      message: "This link has expired or was already used. Ask for a new one.",
    });
  }
  await forgetWrongPasswords(db, `console:${operator.email}`);
  return okResponseSchema.parse({ ok: true });
});
