import { importLearnersRequestSchema, importLearnersResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Import learners from spreadsheet",
  },
});

/** One batch of a spreadsheet. The page shows the progress of the whole file, so no toast. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const input = await readValidatedBody(event, importLearnersRequestSchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, input.institution_id);

  const result = await studentRequest(
    event,
    session.tenant.id,
    // The school code comes from the tenant service, never the browser.
    {
      method: "POST",
      path: "learners/import",
      body: { ...input, institution_code: institution.code },
    },
    payload => importLearnersResponseSchema.parse(payload),
  );
  const saved = input.rows.filter(({ row }) => !result.data.unchanged.includes(row));
  if (saved.length === 0) event.context.auditSkip = true;
  announceCreated(event, saved.map(({ learner }) => ({ name: `${learner.first_name} ${learner.last_name}` })));
  setToast(event, null);
  return result;
});
