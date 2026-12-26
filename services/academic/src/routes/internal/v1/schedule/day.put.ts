import { saveSchoolDayWithTenantRequestSchema, schoolDayResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../utils/db";
import { saveSchoolDay } from "../../../../utils/schedule";

defineRouteMeta({
  openAPI: {
    tags: ["schedule"],
    summary: "Replace the school day",
    operationId: "saveSchoolDay",
    responses: {
      200: { description: "Success" },
      409: { description: "SLOT_IN_USE" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, saveSchoolDayWithTenantRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx =>
    saveSchoolDay(tx, input.tenant_id, input));
  return schoolDayResponseSchema.parse({ data });
});
