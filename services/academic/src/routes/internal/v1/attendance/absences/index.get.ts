import { absenceListResponseSchema, absenceListWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { loadAbsences } from "../../../../../utils/absences";
import { actorFrom } from "../../../../../utils/attendance";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["attendance"],
    summary: "Absence requests from families",
    operationId: "listAbsenceRequests",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, absenceListWithTenantQuerySchema.parse);
  const page = await withTenant(getDatabase(event), query.tenant_id, tx => loadAbsences(tx, query, actorFrom(query)));
  return absenceListResponseSchema.parse(page);
});
