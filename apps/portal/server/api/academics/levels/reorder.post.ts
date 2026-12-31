import {
  educationLevelListResponseSchema,
  reorderLevelsRequestSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "Reorder education levels",
  },
});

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
