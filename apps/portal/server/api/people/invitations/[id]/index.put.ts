import type { Invitation } from "@athena/contracts";
import { hasPermission, idParamsSchema, updatedInvitationResponseSchema, updateInvitationRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "Update an invitation",
  },
});

/** Corrects an open invitation: a new link goes to the new address and the old link stops working. */
export default defineHandler(async (event): Promise<{ data: Invitation }> => {
  const session = await requirePermission(event, "people.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateInvitationRequestSchema.parse);
  await enforceRateLimit(event, "invite", session.user.id);

  const { data, guardian } = await callService(
    event,
    "IDENTITY",
    `/internal/v1/people/invitations/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: {
        ...input,
        tenant_id: session.tenant.id,
        session_id: session.sessionId,
        app_url: getTenantAppUrl(event, await resolveTenant(event)),
      },
    },
    payload => updatedInvitationResponseSchema.parse(payload),
  );

  // The wrong address came from the guardian's record, which reminders and invoices also use.
  if (guardian && hasPermission(session.user.permissions, "learners.manage")) {
    try {
      limitToPermission(event, ["learners.manage"]);
      await studentRequest(
        event,
        session.tenant.id,
        {
          method: "PUT",
          path: "family/email",
          body: { guardian_id: guardian.id, from: guardian.previous_email, to: data.email },
        },
        payload => payload,
      );
    }
    catch (error) {
      console.error("[portal] the guardian's address could not be corrected", error);
    }
  }
  setToast(event, "", {
    params: { email: data.email },
  });
  return { data };
});
