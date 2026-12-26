import { idParamsSchema, intakeResponseSchema, saveIntakeWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { saveIntake } from "../../../../../../utils/admissions";
import { getDatabase } from "../../../../../../utils/db";
import { rethrowAdmissionsUnique } from "../../../../../../utils/errors";

defineRouteMeta({
  openAPI: {
    tags: ["admissions"],
    summary: "Change an intake",
    operationId: "updateIntake",
    responses: {
      200: { description: "Success" },
      404: { description: "YEAR_NOT_FOUND, LEVEL_NOT_FOUND or INTAKE_NOT_FOUND" },
      409: { description: "INTAKE_NAME_TAKEN, INTAKE_IN_USE, LEVEL_HAS_APPLICATIONS or YEAR_CLOSED" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, saveIntakeWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  try {
    const data = await withTenant(db, input.tenant_id, tx => saveIntake(tx, input.tenant_id, id, input));
    return intakeResponseSchema.parse({ data });
  }
  catch (error) {
    return rethrowAdmissionsUnique(error);
  }
});
