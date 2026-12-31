import { moveYearRequestSchema, moveYearResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Promote learners into the next year",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const input = await readValidatedBody(event, moveYearRequestSchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, input.institution_id);

  const result = await studentRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: "year-move",
      body: {
        ...input,
        today: schoolToday(institution),
      },
    },
    payload => moveYearResponseSchema.parse(payload),
  );
  event.context.auditLabel = result.data.class_name;
  setToast(event, "", {
    params: { name: result.data.class_name, count: input.decisions.length },
  });
  return result;
});
