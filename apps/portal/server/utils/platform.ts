import type { PlatformSchoolChangedResponse } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { createError } from "nuxt/server";

/**
 * Requires the person who runs the whole system. Identity checks it again from the live session, and
 * that they use two-step sign-in.
 */
export async function requirePlatformAdmin(event: RequestEvent) {
  const session = await requireAuthenticatedSession(event);
  if (!session.user.platformAdmin) {
    throw createError({
      status: 403,
      statusText: "FORBIDDEN",
      message: "You do not have access to this.",
    });
  }
  return session;
}

/** Says plainly when the school was saved but its administrator got no email. */
export function answerSchoolChange(event: RequestEvent, { data, invitation_sent: sent }: PlatformSchoolChangedResponse) {
  const params = { name: data.name, email: data.invitation?.email };
  if (sent) setToast(event, "sent", { params });
  else setToast(event, "unsent", { params, kind: "warning" });
  return { data };
}
