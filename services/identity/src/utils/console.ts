import type { ConsoleAction, Operator, TeamMember } from "@athena/contracts";
import type { Database, DatabaseTransaction, DbClient, Operator as OperatorRow } from "@athena/database";
import type { H3Event } from "nitro/h3";
import { withConsole } from "@athena/database";
import { createOpaqueToken, decryptSecret, encryptSecret, hashOpaqueToken } from "@athena/platform";
import { HTTPError } from "nitro";
import { insertConsoleEvent } from "../queries/platform/events";
import {
  countRecentOperatorTokens,
  createOperatorToken,
  findOperatorBySession,
  lockOperator,
  touchOperatorSession,
  useOperatorRecoveryCode,
  useOperatorTotpStep,
} from "../queries/platform/operators";
import { buildAuthLink, sendTenantMail } from "./notify";
import { getClientContext } from "./requestContext";
import { countWrongPassword, forgetWrongPasswords, requireSignInAllowed } from "./signInPause";
import { matchingTotpStep } from "./totp";
import { createRecoveryCodes, secretOptions, twoFactorErrors } from "./twoFactor";

/** The console reaches every school, so its sessions are much shorter than a school's. */
export const CONSOLE_SESSION_TTL_MS = 4 * 60 * 60 * 1000;
const CONSOLE_IDLE_MS = 30 * 60 * 1000;
const TOUCH_AFTER_MS = 60 * 1000;

const LINK_TTL_MS = {
  invite: 3 * 24 * 60 * 60 * 1000,
  reset: 60 * 60 * 1000,
} as const;
const MAX_RESETS = 3;
const RESET_WINDOW_MS = 15 * 60 * 1000;

function forbidden() {
  return new HTTPError({
    status: 403,
    statusText: "FORBIDDEN",
    message: "You do not have permission to do this.",
  });
}

export function toOperator(row: OperatorRow): Operator {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
  };
}

export function toTeamMember(row: OperatorRow): TeamMember {
  return {
    ...toOperator(row),
    ready: row.passwordHash !== null && row.totpConfirmedAt !== null,
    last_login_at: row.lastLoginAt?.toISOString() ?? null,
    created_at: row.createdAt.toISOString(),
  };
}

/** Requires a live console session, and the owner role when asked. A removed person's sessions are gone. */
export async function requireOperator(db: Database, sessionId: string, role?: "owner"): Promise<OperatorRow> {
  const operator = await withConsole(db, async (tx) => {
    const session = await findOperatorBySession(tx, sessionId, new Date(Date.now() - CONSOLE_IDLE_MS));
    if (session && Date.now() - session.lastSeenAt.getTime() > TOUCH_AFTER_MS) await touchOperatorSession(tx, sessionId);
    return session?.operator;
  });
  if (!operator) {
    throw new HTTPError({
      status: 401,
      statusText: "CONSOLE_SESSION_INVALID",
      message: "Your console session has ended. Sign in again.",
    });
  }
  if (role && operator.role !== role) throw forbidden();
  return operator;
}

/** Records an event inside the console transaction, so it stands or falls with the change. */
export async function recordConsoleEvent(
  event: H3Event,
  tx: DbClient,
  action: ConsoleAction,
  operator: Pick<OperatorRow, "id" | "name"> | null,
  subject?: string,
) {
  await insertConsoleEvent(tx, {
    action,
    operatorId: operator?.id ?? null,
    operatorName: operator?.name ?? null,
    subject: subject?.slice(0, 200) ?? null,
    ip: getClientContext(event).ip ?? null,
  });
}

const totpContext = (operatorId: string) => secretOptions(`platform.operator:${operatorId}`);
const recoveryHash = (operatorId: string, code: string) => hashOpaqueToken(`console:${operatorId}:${code}`);

export async function encryptOperatorSecret(operatorId: string, secret: string): Promise<string> {
  return (await encryptSecret(secret, totpContext(operatorId))).ciphertext;
}

/** Ten new recovery codes, with the hashes to store. */
export async function newOperatorRecoveryCodes(operatorId: string) {
  const { plain, readable } = createRecoveryCodes();
  return { readable, hashes: await Promise.all(plain.map(code => recoveryHash(operatorId, code))) };
}

/** Checks and spends a code from the app. A recovery code only works once the app is set up. */
export async function spendOperatorCode(tx: DatabaseTransaction, operatorId: string, code: string): Promise<boolean> {
  const row = await lockOperator(tx, operatorId);
  if (!row?.totpSecretCiphertext) return false;
  if (code.length !== 6) {
    return row.totpConfirmedAt !== null && useOperatorRecoveryCode(tx, operatorId, await recoveryHash(operatorId, code));
  }
  const secret = await decryptSecret(row.totpSecretCiphertext, totpContext(operatorId));
  const step = await matchingTotpStep(secret, code);
  return step !== null && useOperatorTotpStep(tx, operatorId, step);
}

/**
 * Asks for a fresh code before a change to who gets in. Wrong codes are counted outside the change and
 * pause further tries, so somebody with a stolen session cannot guess one.
 */
export async function requireFreshCode(event: H3Event, db: Database, operator: OperatorRow, code: string): Promise<void> {
  const key = `console-code:${operator.id}`;
  try {
    await requireSignInAllowed(db, key);
  }
  catch {
    throw new HTTPError({
      status: 429,
      statusText: "TOO_MANY_CODES",
      message: "Too many wrong codes. Wait a while and try again.",
    });
  }
  if (await withConsole(db, tx => spendOperatorCode(tx, operator.id, code))) {
    await forgetWrongPasswords(db, key);
    return;
  }
  await countWrongPassword(db, key);
  await withConsole(db, tx => recordConsoleEvent(event, tx, "code_refused", operator));
  throw twoFactorErrors.invalidCode();
}

/** Issues the emailed link to choose a password; null when too many were sent. */
export async function issuePasswordLink(tx: DatabaseTransaction, operatorId: string, kind: keyof typeof LINK_TTL_MS) {
  if (kind === "reset") {
    const recent = await countRecentOperatorTokens(tx, operatorId, "password", new Date(Date.now() - RESET_WINDOW_MS));
    if (recent >= MAX_RESETS) return null;
  }
  const token = createOpaqueToken();
  await createOperatorToken(tx, {
    operatorId,
    purpose: "password",
    tokenHash: await hashOpaqueToken(token),
    expiresAt: new Date(Date.now() + LINK_TTL_MS[kind]),
  });
  return token;
}

/** The system's own mail: no school's name, colours or mail server. */
export function systemMail(to: string, name: string, data: Record<string, string>) {
  return {
    tenantId: null,
    to,
    template: "notice" as const,
    data: { tenant_name: "Athena", name, ...data },
  };
}

/** Emails a new team member their link; false when the mail server refused it. */
export async function sendTeamInvitation(
  event: H3Event,
  input: { member: OperatorRow; token: string; appUrl: string; inviterName: string },
): Promise<boolean> {
  try {
    await sendTenantMail(event, systemMail(input.member.email, input.member.name, {
      heading: "You have access to the Athena console",
      message: `${input.inviterName} gave you access to the console that manages every school on Athena. Choose a password to begin. You also need an authenticator app on your phone.`,
      action_label: "Choose a password",
      action_url: buildAuthLink(input.appUrl, "/console/set-password", input.token),
      footnote: "This link works for 3 days. If you did not expect it, tell the person who sent it.",
    }));
    return true;
  }
  catch (error) {
    console.error("[identity] console invitation was not delivered", error instanceof Error
      ? error.message
      : String(error));
    return false;
  }
}
