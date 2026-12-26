import { respondApplicationWithTenantRequestSchema, trackedApplicationResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { respondToApplication } from "../../../../../utils/admissions";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["admissions"],
    summary: "Accept, decline or withdraw through the private link",
    operationId: "respondToApplication",
    responses: {
      200: { description: "Success" },
      404: { description: "APPLICATION_NOT_FOUND" },
      409: { description: "INVALID_STATUS_CHANGE or OFFER_EXPIRED" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, respondApplicationWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, input.tenant_id, tx =>
    respondToApplication(tx, input.tenant_id, input, input.school_dates));
  return trackedApplicationResponseSchema.parse({ data });
});
