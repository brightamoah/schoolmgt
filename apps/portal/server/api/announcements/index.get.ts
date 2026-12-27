import { announcementListQuerySchema, announcementListResponseSchema, hasPermission } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

/** For staff. Those who write announcements also see the ones that ended. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.view");
  const query = await getValidatedQuery(event, announcementListQuerySchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, query.institution_id);
  const canWrite = hasPermission(session.user.permissions, "announcements.manage");

  return announcementRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "",
      query: {
        institution_id: institution.id,
        today: schoolToday(institution),
        include_ended: String(canWrite),
      },
    },
    payload => announcementListResponseSchema.parse(payload),
  );
});
