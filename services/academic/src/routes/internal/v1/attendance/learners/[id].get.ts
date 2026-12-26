import type { LearnerAttendance } from "@athena/contracts";
import { idParamsSchema, learnerAttendanceResponseSchema, learnerAttendanceWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { loadLearnerAttendance } from "../../../../../utils/attendance";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["attendance"],
    summary: "Learner attendance",
    description: "Totals and recent absences or lateness of one learner. Defaults to the current term of the learner's latest enrolment.",
    operationId: "getLearnerAttendance",
    responses: {
      200: { description: "Attendance" },
      404: { description: "LEARNER_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: LearnerAttendance }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, learnerAttendanceWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const attendance = await withTenant(db, query.tenant_id, tx =>
    loadLearnerAttendance(tx, query.tenant_id, id, query));
  return learnerAttendanceResponseSchema.parse({ data: attendance });
});
