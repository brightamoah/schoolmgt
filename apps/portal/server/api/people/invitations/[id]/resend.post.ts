import { idParamsSchema, invitationResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "Resend an invitation",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "people.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  await enforceRateLimit(event, "invite", session.user.id);

  return callService(
    event,
    "IDENTITY",
    `/internal/v1/people/invitations/${encodeURIComponent(id)}/resend`,
    {
      method: "POST",
      body: {
        tenant_id: session.tenant.id,
        session_id: session.sessionId,
        app_url: getTenantAppUrl(event, await resolveTenant(event)),
      },
    },
    payload => invitationResponseSchema.parse(payload),
  );
});
