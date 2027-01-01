import { birthdayQuerySchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "Birthdays of learners and staff between two dates",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.view", "organisation.view");
  const query = await getValidatedQuery(event, birthdayQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);
  return { data: await loadBirthdays(event, session, query) };
});
