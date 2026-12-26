import { familyLearnerListResponseSchema } from "@athena/contracts";
import { defineHandler } from "nuxt/server";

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
