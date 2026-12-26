import { classReportQuerySchema, classReportResponseSchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

export default defineHandler(async (event) => {
  const { session, actor } = await requireAttendanceActor(event, { write: false });
  const query = await getValidatedQuery(event, classReportQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return attendanceRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "reports/class",
      query: {
        ...actor,
        ...query,
      },
    },
    payload => classReportResponseSchema.parse(payload),
  );
});
