import type { OkResponse } from "@athena/contracts";
import { idParamsSchema, okResponseSchema, tenantScopeSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { deleteCourse } from "../../../../../../queries/academic/courses";
import { getDatabase } from "../../../../../../utils/db";
import { academicErrors, isForeignKeyViolation } from "../../../../../../utils/errors";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Delete a course or subject",
    description: "Deletes a course. Archive it instead to keep it for history.",
    operationId: "deleteCourse",
    responses: {
      200: { description: "Course deleted" },
      404: { description: "COURSE_NOT_FOUND" },
      409: { description: "COURSE_IN_USE" },
    },
  },
});

export default defineHandler(async (event): Promise<OkResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { tenant_id: tenantId } = await getValidatedQuery(event, tenantScopeSchema.parse);
  const db = getDatabase(event);

  const deleted = await withTenant(db, tenantId, tx => deleteCourse(tx, tenantId, id))
    .catch((error: unknown) => {
      throw isForeignKeyViolation(error)
        ? academicErrors.courseInUse()
        : error;
    });
  if (!deleted) throw academicErrors.courseNotFound();

  return okResponseSchema.parse({ ok: true });
});
