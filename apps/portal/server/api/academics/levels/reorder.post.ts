import {
  educationLevelListResponseSchema,
  reorderLevelsRequestSchema,
} from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const input = await readValidatedBody(event, reorderLevelsRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return academicRequest(
    event,
    session.tenant.id,
    { method: "POST", path: "levels/reorder", body: input },
    payload => educationLevelListResponseSchema.parse(payload),
  );
});
