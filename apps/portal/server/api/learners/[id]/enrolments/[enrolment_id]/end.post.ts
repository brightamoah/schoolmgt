import { endEnrolmentRequestSchema, enrolmentParamsSchema, learnerResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "End a learner enrolment",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const { id, enrolment_id: enrolmentId } = await getValidatedRouterParams(event, enrolmentParamsSchema.parse);
  const input = await readValidatedBody(event, endEnrolmentRequestSchema.parse);

  return studentRequest(
    event,
    session.tenant.id,
    { method: "POST", path: `learners/${encodeId(id)}/enrolments/${encodeId(enrolmentId)}/end`, body: input },
    payload => learnerResponseSchema.parse(payload),
  );
});
