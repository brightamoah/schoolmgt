import { announcementListResponseSchema, hasModule, localDate } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Family"],
    summary: "List announcements for family",
  },
});

/**
 * Announcements for the learners linked to the signed-in account; empty for everyone else. One day for all
 * linked schools, whatever their time zones: an announcement may end a few hours early or late.
 */
export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);

  const institutions = await listTenantInstitutions(event, session.tenant.id);
  const { data } = await announcementRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "/family",
      query: {
        user_id: session.user.id,
        today: localDate("UTC"),
      },
    },
    payload => announcementListResponseSchema.parse(payload),
  );
  return {
    data: data.filter(item => hasModule(institutions.find(school => school.id === item.institution_id), "announcements")),
  };
});
