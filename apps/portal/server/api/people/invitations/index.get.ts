import { invitationListQuerySchema, invitationListResponseSchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "people.view");
  const input = await getValidatedQuery(event, invitationListQuerySchema.parse);

  const query = new URLSearchParams({
    tenant_id: session.tenant.id,
    session_id: session.sessionId,
    include_closed: input.include_closed,
  });

  return callService(
    event,
    "IDENTITY",
    `/internal/v1/people/invitations?${query}`,
    { method: "GET" },
    payload => invitationListResponseSchema.parse(payload),
  );
});
