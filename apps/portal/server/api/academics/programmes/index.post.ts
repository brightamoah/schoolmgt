import {
  createProgrammeRequestSchema,
  programmeListResponseSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "Create programmes",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const input = await readValidatedBody(event, createProgrammeRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  const answer = await academicRequest(
    event,
    session.tenant.id,
    { method: "POST", path: "programmes", body: input },
    payload => programmeListResponseSchema.parse(payload),
  );
  announceCreated(event, answer.data);
  return answer;
});
