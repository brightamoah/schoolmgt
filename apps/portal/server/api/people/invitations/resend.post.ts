import type { ResendInvitationsResponse } from "@athena/contracts";
import { resendInvitationsRequestSchema, resendInvitationsResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "Resend several invitations",
  },
});

export default defineHandler(async (event): Promise<ResendInvitationsResponse> => {
  const session = await requirePermission(event, "people.manage");
  const { ids } = await readValidatedBody(event, resendInvitationsRequestSchema.parse);
  await enforceRateLimit(event, "invite", session.user.id);

  const result = await callService(
    event,
    "IDENTITY",
    "/internal/v1/people/invitations/resend",
    {
      method: "POST",
      body: {
        ids,
        tenant_id: session.tenant.id,
        session_id: session.sessionId,
        app_url: getTenantAppUrl(event, await resolveTenant(event)),
      },
    },
    payload => resendInvitationsResponseSchema.parse(payload),
  );
  announceInvitations(event, result.data.resent.map(item => item.name), result.data.refused.length);
  return result;
});
