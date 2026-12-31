import {
  classGroupListResponseSchema,
  createClassGroupRequestSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "Create classes",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const input = await readValidatedBody(event, createClassGroupRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  const answer = await academicRequest(
    event,
    session.tenant.id,
    { method: "POST", path: "classes", body: input },
    payload => classGroupListResponseSchema.parse(payload),
  );
  announceCreated(event, answer.data);
  return answer;
});
