import { trackApplicationWithTenantRequestSchema, trackedApplicationResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { trackApplication } from "../../../../../utils/admissions";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["admissions"],
    summary: "An application seen through its private link",
    operationId: "trackApplication",
    responses: {
      200: { description: "Success" },
      404: { description: "APPLICATION_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, trackApplicationWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, input.tenant_id, tx =>
    trackApplication(tx, input.tenant_id, input.token, input.school_dates));
  return trackedApplicationResponseSchema.parse({ data });
});
