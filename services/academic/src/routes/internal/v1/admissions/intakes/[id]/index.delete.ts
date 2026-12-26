import { idParamsSchema, institutionScopeSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { removeIntake } from "../../../../../../utils/admissions";
import { getDatabase } from "../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["admissions"],
    summary: "Delete an intake without applications",
    operationId: "deleteIntake",
    responses: {
      200: { description: "Success" },
      404: { description: "INTAKE_NOT_FOUND" },
      409: { description: "INTAKE_IN_USE" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, institutionScopeSchema.parse);
  const db = getDatabase(event);
  await withTenant(db, query.tenant_id, tx => removeIntake(tx, query.tenant_id, id, query.institution_id));
  return { ok: true as const };
});
