import { applicationReceiptResponseSchema, submitApplicationWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { submitApplication } from "../../../../../utils/admissions";
import { getDatabase } from "../../../../../utils/db";
import { rethrowAdmissionsUnique } from "../../../../../utils/errors";

defineRouteMeta({
  openAPI: {
    tags: ["admissions"],
    summary: "Submit an application",
    operationId: "submitApplication",
    responses: {
      200: { description: "Success" },
      404: { description: "INTAKE_NOT_FOUND or LEVEL_NOT_FOUND" },
      409: { description: "INTAKE_CLOSED or ALREADY_APPLIED" },
      422: { description: "BIRTH_DATE_INVALID" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, submitApplicationWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  try {
    const data = await withTenant(db, input.tenant_id, tx => submitApplication(tx, input));
    return applicationReceiptResponseSchema.parse({ data });
  }
  catch (error) {
    return rethrowAdmissionsUnique(error);
  }
});
