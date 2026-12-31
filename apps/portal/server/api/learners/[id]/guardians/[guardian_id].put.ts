import {
  learnerGuardianParamsSchema,
  learnerResponseSchema,
  updateLearnerGuardianRequestSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Update a learner guardian",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const { id, guardian_id: guardianId } = await getValidatedRouterParams(event, learnerGuardianParamsSchema.parse);
  const input = await readValidatedBody(event, updateLearnerGuardianRequestSchema.parse);

  return studentRequest(
    event,
    session.tenant.id,
    { method: "PUT", path: `learners/${encodeId(id)}/guardians/${encodeId(guardianId)}`, body: input },
    payload => learnerResponseSchema.parse(payload),
  );
});
