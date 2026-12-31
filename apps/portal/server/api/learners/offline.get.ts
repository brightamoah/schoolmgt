import { hasPermission, learnersOfflineQuerySchema, learnersPackPageResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Download learners for offline use",
  },
});

/** What a device keeps to look learners up without internet: everybody only for people who manage learners. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.view");
  const query = await getValidatedQuery(event, learnersOfflineQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return studentRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "offline",
      query: {
        ...query,
        actor_user_id: session.user.id,
        every_learner: hasPermission(session.user.permissions, "learners.manage"),
      },
    },
    payload => learnersPackPageResponseSchema.parse(payload),
  );
});
