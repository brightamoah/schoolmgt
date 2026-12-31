import { classGroupListResponseSchema, copyClassesRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "Copy classes into another academic year",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const input = await readValidatedBody(event, copyClassesRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  const answer = await academicRequest(
    event,
    session.tenant.id,
    { method: "POST", path: "classes/copy", body: input },
    payload => classGroupListResponseSchema.parse(payload),
  );
  announceCreated(event, answer.data);
  return answer;
});
