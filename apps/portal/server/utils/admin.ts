import type { H3Event } from "h3";
import { isAdminRole } from "@athena/contracts";

/**
 * Requires a signed-in tenant administrator. The role comes from the session, which
 * `01.session` re-validates against identity, so demotions apply within the cache window.
 */
export async function requireTenantAdmin(event: H3Event) {
  const session = await requireAuthenticatedSession(event);

  if (!isAdminRole(session.user.role)) {
    throw createError({
      statusCode: 403,
      statusMessage: "ADMIN_REQUIRED",
      message: "Only institution administrators can change these settings.",
    });
  }

  return session;
}
