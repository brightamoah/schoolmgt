import { auditExportQuerySchema, auditExportResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Audit"],
    summary: "Export audit log as CSV",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "audit.view");
  await requireEverySchool(event, session.tenant.id);
  const query = await getValidatedQuery(event, auditExportQuerySchema.parse);
  const [institution] = await listTenantInstitutions(event, session.tenant.id);

  return identityRequest(
    event,
    session,
    {
      method: "GET",
      path: "audit/export",
      query: { ...query, time_zone: institution?.timezone },
    },
    payload => auditExportResponseSchema.parse(payload),
  );
});
