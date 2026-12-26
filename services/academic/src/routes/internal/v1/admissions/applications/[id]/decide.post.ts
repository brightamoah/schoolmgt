import {
  decideApplicationWithTenantRequestSchema,
  decidedApplicationResponseSchema,
  idParamsSchema,
} from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { decideApplication } from "../../../../../../utils/admissions";
import { getDatabase } from "../../../../../../utils/db";
import { rethrowAdmissionsUnique } from "../../../../../../utils/errors";

defineRouteMeta({
  openAPI: {
    tags: ["admissions"],
    summary: "Move an application to another status",
    operationId: "decideApplication",
    responses: {
      200: { description: "Success" },
      404: { description: "APPLICATION_NOT_FOUND" },
      409: { description: "INVALID_STATUS_CHANGE, LEVEL_FULL or ALREADY_APPLIED" },
      422: { description: "OFFER_DATE_PAST" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, decideApplicationWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  try {
    const data = await withTenant(db, input.tenant_id, tx => decideApplication(tx, id, input));
    return decidedApplicationResponseSchema.parse({ data });
  }
  catch (error) {
    return rethrowAdmissionsUnique(error);
  }
});
