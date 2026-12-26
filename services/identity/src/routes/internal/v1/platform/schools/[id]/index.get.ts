import { accountSessionQuerySchema, idParamsSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { findSchool } from "../../../../../../queries/tenant/schools";
import { getDatabase } from "../../../../../../utils/db";
import { requirePlatformAdmin, schoolNotFound, toSchoolDetails } from "../../../../../../utils/platform";

defineRouteMeta({
  openAPI: {
    tags: ["platform"],
    summary: "A school and the state of its first administrator",
    operationId: "getSchool",
    responses: {
      200: { description: "Success" },
      403: { description: "FORBIDDEN or PLATFORM_TWO_FACTOR_REQUIRED" },
      404: { description: "SCHOOL_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, accountSessionQuerySchema.parse);
  const db = getDatabase(event);
  await withTenant(db, query.tenant_id, tx => requirePlatformAdmin(tx, query.session_id, query.tenant_id));

  const data = await withTenant(db, id, async (tx) => {
    const school = await findSchool(tx, id);
    if (!school) throw schoolNotFound();
    return toSchoolDetails(tx, school);
  });
  return { data };
});
