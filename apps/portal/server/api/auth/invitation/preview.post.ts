import { invitationPreviewRequestSchema, invitationPreviewResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Auth"],
    summary: "Preview an invitation",
  },
});

export default defineHandler(async (event) => {
  const tenant = await resolveTenant(event);
  const input = await readValidatedBody(event, invitationPreviewRequestSchema.parse);
  await enforceRateLimit(event, "invitation-preview");

  return callService(
    event,
    "IDENTITY",
    "/internal/v1/people/invitations/preview",
    {
      method: "POST",
      body: { ...input, tenant_id: tenant.id },
    },
    payload => invitationPreviewResponseSchema.parse(payload),
  );
});
