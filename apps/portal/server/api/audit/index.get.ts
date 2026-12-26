import { auditListQuerySchema, auditListResponseSchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "audit.view");
  const query = await getValidatedQuery(event, auditListQuerySchema.parse);
  const [institution] = await listTenantInstitutions(event, session.tenant.id);

  return identityRequest(
    event,
    session,
    {
      method: "GET",
      path: "audit",
      query: { ...query, time_zone: institution?.timezone },
    },
    payload => auditListResponseSchema.parse(payload),
  );
});
