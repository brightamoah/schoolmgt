import { createHouseRequestSchema, houseListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Create houses",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const input = await readValidatedBody(event, createHouseRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  const answer = await studentRequest(
    event,
    session.tenant.id,
    { method: "POST", path: "houses", body: input },
    payload => houseListResponseSchema.parse(payload),
  );
  announceCreated(event, answer.data);
  return answer;
});
