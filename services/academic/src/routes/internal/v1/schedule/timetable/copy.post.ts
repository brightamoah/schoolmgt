import { copyTimetableResponseSchema, copyTimetableWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { copyTimetable } from "../../../../../utils/schedule";

defineRouteMeta({
  openAPI: {
    tags: ["schedule"],
    summary: "Copy the lessons of another term of the year",
    operationId: "copyTimetable",
    responses: {
      200: { description: "Success" },
      409: { description: "TIMETABLE_NOT_EMPTY or PERIOD_CLOSED" },
      422: { description: "COPY_YEAR" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, copyTimetableWithTenantRequestSchema.parse);
  const copied = await withTenant(getDatabase(event), input.tenant_id, tx =>
    copyTimetable(tx, input.tenant_id, input));
  return copyTimetableResponseSchema.parse({
    data: { copied },
  });
});
