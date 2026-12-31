import { assessmentOfflineQuerySchema, assessmentPackResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Assessment"],
    summary: "Download offline assessment bundle",
  },
});

/** What a device keeps to enter marks without internet: only the subjects this person teaches. */
export default defineHandler(async (event) => {
  const { session, actor } = await requireAssessmentActor(event, { write: true });
  const query = await getValidatedQuery(event, assessmentOfflineQuerySchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, query.institution_id);

  return assessmentRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "offline",
      query: {
        ...actor,
        ...query,
        today: schoolToday(institution),
      },
    },
    payload => assessmentPackResponseSchema.parse(payload),
  );
});
