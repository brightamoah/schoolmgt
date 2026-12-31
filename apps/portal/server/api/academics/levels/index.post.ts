import {
  createEducationLevelRequestSchema,
  educationLevelListResponseSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "Create education levels",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const input = await readValidatedBody(event, createEducationLevelRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  const answer = await academicRequest(
    event,
    session.tenant.id,
    { method: "POST", path: "levels", body: input },
    payload => educationLevelListResponseSchema.parse(payload),
  );
  announceCreated(event, answer.data);
  return answer;
});
