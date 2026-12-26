import { addHolidaysResponseSchema, addHolidaysWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../utils/db";
import { addHolidays } from "../../../../utils/schedule";

defineRouteMeta({
  openAPI: {
    tags: ["schedule"],
    summary: "Add public holidays to the calendar",
    description: "Skips days that already have a whole-school holiday.",
    operationId: "addHolidays",
    responses: {
      200: { description: "How many were added" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, addHolidaysWithTenantRequestSchema.parse);
  const added = await withTenant(getDatabase(event), input.tenant_id, tx =>
    addHolidays(tx, input.tenant_id, input));
  return addHolidaysResponseSchema.parse({
    data: { added },
  });
});
