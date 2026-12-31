import type { InvitePeopleResponse } from "@athena/contracts";
import { invitePeopleRequestSchema, invitePeopleResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "Send invitations",
  },
});

/** Invites one person or a whole team in one request. The emails go to the queue, so nobody waits for them. */
export default defineHandler(async (event): Promise<InvitePeopleResponse> => {
  const session = await requirePermission(event, "people.manage");
  const input = await readValidatedBody(event, invitePeopleRequestSchema.parse);
  await enforceRateLimit(event, "invite", session.user.id);

  const result = await callService(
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
    payload => invitePeopleResponseSchema.parse(payload),
  );
  const refused = new Set(result.data.refused.map(item => item.index));
  announceInvitations(event, input.items.filter((_, index) => !refused.has(index)).map(item => item.name), refused.size);
  return result;
});
