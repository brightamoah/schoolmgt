import type { OkResponse } from "@athena/contracts";
import { idParamsSchema, institutionScopeSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { getDatabase } from "../../../../../../utils/db";
import { removeTeacher } from "../../../../../../utils/teachers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Remove a teacher",
    description: "Takes somebody off the list of teachers. Refused while they have classes, subjects or lessons in an open year.",
    operationId: "removeTeacher",
    responses: {
      200: { description: "Removed" },
      404: { description: "TEACHER_NOT_FOUND" },
      409: { description: "IN_USE" },
    },
  },
});

export default defineHandler(async (event): Promise<OkResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, institutionScopeSchema.parse);
  await withTenant(getDatabase(event), query.tenant_id, tx => removeTeacher(tx, query.tenant_id, query.institution_id, id));
  return { ok: true };
});
