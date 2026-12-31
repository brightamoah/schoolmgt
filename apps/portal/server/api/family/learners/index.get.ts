import { familyLearnerListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Family"],
    summary: "List learners linked to the family account",
  },
});

/** The learners linked to the signed-in account. No permission needed: the link is the access. */
export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  return studentRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "family/learners",
      query: { user_id: session.user.id },
    },
    payload => familyLearnerListResponseSchema.parse(payload),
  );
});
