import { createInvitationRequestSchema, invitationResponseSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "people.manage");
  const input = await readValidatedBody(event, createInvitationRequestSchema.parse);
  // Every invitation sends an email: throttle per admin.
  await enforceRateLimit(event, "invite", session.user.id, "bulk");

  return callService(
    event,
    "IDENTITY",
    "/internal/v1/people/invitations",
    {
      method: "POST",
      body: {
        ...input,
        tenant_id: session.tenant.id,
        session_id: session.sessionId,
        app_url: getTenantAppUrl(event, await resolveTenant(event)),
      },
    },
    payload => invitationResponseSchema.parse(payload),
  );
});
