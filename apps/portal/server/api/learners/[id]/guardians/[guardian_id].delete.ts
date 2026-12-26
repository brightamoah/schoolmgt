import { learnerGuardianParamsSchema, learnerResponseSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const { id, guardian_id: guardianId } = await getValidatedRouterParams(event, learnerGuardianParamsSchema.parse);

  return studentRequest(
    event,
    session.tenant.id,
    { method: "DELETE", path: `learners/${encodeId(id)}/guardians/${encodeId(guardianId)}` },
    payload => learnerResponseSchema.parse(payload),
  );
});
