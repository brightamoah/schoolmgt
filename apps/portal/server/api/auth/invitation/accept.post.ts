import type { acceptInvitationResponseSchema } from "@athena/contracts";
import type { z } from "zod";
import { acceptedInvitationResponseSchema, acceptInvitationRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Auth"],
    summary: "Accept a staff or family invitation",
  },
});

export default defineHandler(async (event): Promise<z.infer<typeof acceptInvitationResponseSchema>> => {
  const tenant = await resolveTenant(event);
  const input = await readValidatedBody(event, acceptInvitationRequestSchema.parse);
  await enforceRateLimit(event, "invitation-accept");

  const accepted = await callService(
    event,
    "IDENTITY",
    "/internal/v1/people/invitations/accept",
    {
      method: "POST",
      body: { ...input, tenant_id: tenant.id },
      forwardClient: true,
    },
    payload => acceptedInvitationResponseSchema.parse(payload),
  );

  if (accepted.subject) {
    try {
      await setFamilyAccount(event, tenant.id, accepted.subject, accepted.user_id);
    }
    catch (error) {
      // The account is ready and the invitation is used up. Staff link it by giving access again.
      console.error("[portal] family account could not be linked", error);
    }
  }
  return { ok: accepted.ok, email: accepted.email };
});
