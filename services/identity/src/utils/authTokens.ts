import type { DbClient } from "@athena/database";
import type { AuthTokenPurpose } from "../queries/identity/tokens";
import { uuidv7 } from "@athena/domain-kit";
import { createOpaqueToken, hashOpaqueToken } from "@athena/platform";
import {
  countRecentAuthTokens,
  createAuthToken,
  invalidateAuthTokens,
} from "../queries/identity/tokens";

export const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
export const RESET_TTL_MS = 60 * 60 * 1000;

/** At most this many emailed tokens per user and purpose in the throttle window. */
const MAX_TOKENS_PER_WINDOW = 3;
const THROTTLE_WINDOW_MS = 15 * 60 * 1000;

type IssueAuthTokenInput = {
  tenantId: string;
  userId: string;
  purpose: AuthTokenPurpose;
  ttlMs: number;
};

/** Replaces any outstanding token of the same purpose. Run inside the tenant transaction. */
export async function issueAuthToken(db: DbClient, input: IssueAuthTokenInput): Promise<string> {
  const token = createOpaqueToken();

  await invalidateAuthTokens(db, input.userId, input.purpose);
  await createAuthToken(db, {
    id: uuidv7(),
    tenantId: input.tenantId,
    userId: input.userId,
    purpose: input.purpose,
    tokenHash: await hashOpaqueToken(token),
    expiresAt: new Date(Date.now() + input.ttlMs),
  });

  return token;
}

/** True when the user has already been sent too many links of this purpose recently. */
export async function isTokenIssueThrottled(
  db: DbClient,
  userId: string,
  purpose: AuthTokenPurpose,
): Promise<boolean> {
  const since = new Date(Date.now() - THROTTLE_WINDOW_MS);
  return (await countRecentAuthTokens(db, userId, purpose, since)) >= MAX_TOKENS_PER_WINDOW;
}
