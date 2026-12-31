import { familySubjectQuerySchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Revoke family portal access",
  },
});

/** Removes portal access. The account stays; it just no longer sees this record. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const query = await getValidatedQuery(event, familySubjectQuerySchema.parse);
  await setFamilyAccount(event, session.tenant.id, { type: query.subject_type, id: query.subject_id }, null);
  return { ok: true as const };
});
