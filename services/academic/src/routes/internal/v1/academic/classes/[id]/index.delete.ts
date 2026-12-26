import type { OkResponse } from "@athena/contracts";
import { idParamsSchema, okResponseSchema, tenantScopeSchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { deleteClass } from "../../../../../../queries/academic/classes";
import { countClassEnrolments } from "../../../../../../queries/student/enrolments";
import { getDatabase } from "../../../../../../utils/db";
import { academicErrors, studentErrors } from "../../../../../../utils/errors";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Delete a class",
    description:
      "Deletes a class and its teacher assignments. Classes with enrolments (current or past) cannot be deleted; archive them instead.",
    operationId: "deleteClassGroup",
    responses: {
      200: { description: "Class deleted" },
      404: { description: "CLASS_NOT_FOUND" },
      409: { description: "CLASS_IN_USE" },
    },
  },
});

export default defineHandler(async (event): Promise<OkResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { tenant_id: tenantId } = await getValidatedQuery(event, tenantScopeSchema.parse);
  const db = getDatabase(event);

  const deleted = await withTenant(db, tenantId, async (tx) => {
    if ((await countClassEnrolments(tx, tenantId, id)) > 0) throw studentErrors.classInUse();
    return deleteClass(tx, tenantId, id);
  });
  if (!deleted) throw academicErrors.classNotFound();

  return okResponseSchema.parse({ ok: true });
});
