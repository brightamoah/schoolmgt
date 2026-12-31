import { enrolmentParamsSchema, learnerResponseSchema, moveEnrolmentRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Move a learner to another class",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const { id, enrolment_id: enrolmentId } = await getValidatedRouterParams(event, enrolmentParamsSchema.parse);
  const input = await readValidatedBody(event, moveEnrolmentRequestSchema.parse);

  return studentRequest(
    event,
    session.tenant.id,
    { method: "POST", path: `learners/${encodeId(id)}/enrolments/${encodeId(enrolmentId)}/move`, body: input },
    payload => learnerResponseSchema.parse(payload),
  );
});
