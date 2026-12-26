import { applicationResponseSchema, enrolApplicationWithTenantRequestSchema, idParamsSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { enrolApplication } from "../../../../../../utils/admissions";
import { getDatabase } from "../../../../../../utils/db";
import { rethrowAdmissionsUnique } from "../../../../../../utils/errors";

defineRouteMeta({
  openAPI: {
    tags: ["admissions"],
    summary: "Create the learner of an accepted application",
    operationId: "enrolApplication",
    responses: {
      200: { description: "Success" },
      404: { description: "APPLICATION_NOT_FOUND or GUARDIAN_NOT_FOUND" },
      409: { description: "INVALID_STATUS_CHANGE, YEAR_CLOSED, CLASS_ARCHIVED or CLASS_FULL" },
      422: { description: "BIRTH_DATE_INVALID or INVALID_REFERENCE" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, enrolApplicationWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  try {
    const data = await withTenant(db, input.tenant_id, tx => enrolApplication(tx, id, input));
    return applicationResponseSchema.parse({ data });
  }
  catch (error) {
    return rethrowAdmissionsUnique(error);
  }
});
