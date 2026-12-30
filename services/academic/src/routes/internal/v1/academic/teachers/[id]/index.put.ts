import type { OkResponse } from "@athena/contracts";
import { idParamsSchema, saveTeacherWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../../utils/db";
import { saveTeacher } from "../../../../../../utils/teachers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Set what somebody teaches",
    description: "The subjects a person can teach and, for one open year, their classes and the subjects they take in each class. `id` is the user.",
    operationId: "saveTeacher",
    responses: {
      200: { description: "Saved" },
      404: { description: "COURSE_NOT_FOUND, CLASS_NOT_FOUND or YEAR_NOT_FOUND" },
      409: { description: "YEAR_CLOSED" },
    },
  },
});

export default defineHandler(async (event): Promise<OkResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, saveTeacherWithTenantRequestSchema.parse);
  await withTenant(getDatabase(event), input.tenant_id, tx => saveTeacher(tx, input.tenant_id, id, input));
  return { ok: true };
});
