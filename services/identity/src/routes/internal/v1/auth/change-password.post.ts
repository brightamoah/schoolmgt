import { changePasswordWithTenantRequestSchema } from "@athena/contracts";
import { setUserContext, withTenant } from "@athena/database";
import { hashPassword, verifyPassword } from "@athena/platform";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { findActiveSession, revokeOtherUserSessions } from "../../../../queries/identity/sessions";
import { invalidateAuthTokens } from "../../../../queries/identity/tokens";
import { updatePasswordHash } from "../../../../queries/identity/users";
import { getDatabase } from "../../../../utils/db";
import { sendAuthMail } from "../../../../utils/notify";
import { requireOpenTenant } from "../../../../utils/tenantAccess";

defineRouteMeta({
  openAPI: {
    tags: ["auth"],
    summary: "Change the password for the signed-in user",
    description: "Revokes every other session of the user, in every tenant.",
    operationId: "changePassword",
    responses: {
      200: { description: "Password changed" },
      400: { description: "Current password is incorrect" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, changePasswordWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenant = await requireOpenTenant(db, input.tenant_id);
  const newHash = await hashPassword(input.new_password);

  const result = await withTenant(db, tenant.id, async (tx) => {
    const session = await findActiveSession(tx, input.session_id, tenant.id);
    if (!session?.user || session.user.status !== "active") return { error: "session" as const };

    const user = session.user;
    if (!(await verifyPassword(user.passwordHash, input.current_password))) {
      return { error: "current" as const };
    }
    // The current password was just checked, so comparing the two saves hashing a third time.
    if (input.new_password === input.current_password) {
      return { error: "unchanged" as const };
    }

    await setUserContext(tx, user.id);
    await updatePasswordHash(tx, user.id, newHash);
    await invalidateAuthTokens(tx, user.id, "password_reset");
    await revokeOtherUserSessions(tx, user.id, session.id);
    return { user };
  });

  if ("error" in result) {
    const errors = {
      session: { status: 401, statusText: "SESSION_INVALID", message: "Your session has expired. Sign in again." },
      current: { status: 400, statusText: "CURRENT_PASSWORD_INVALID", message: "The current password is incorrect." },
      unchanged: { status: 400, statusText: "PASSWORD_UNCHANGED", message: "Choose a password you have not used before." },
    } as const;
    throw new HTTPError(errors[result.error]);
  }

  await sendAuthMail(event, {
    tenantId: tenant.id,
    to: result.user.email,
    template: "password_changed",
    data: { name: result.user.name, tenant_name: tenant.name },
  });

  return { ok: true };
});
