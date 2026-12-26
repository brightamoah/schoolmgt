import type { ClassRegister } from "@athena/contracts";
import { classRegisterResponseSchema, registerWithTenantQuerySchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { actorFrom, loadClassRegister } from "../../../../utils/attendance";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["attendance"],
    summary: "Class register",
    description: "The learners in a class on a day with their marks, whether the actor may change it, and the correction history.",
    operationId: "getClassRegister",
    responses: {
      200: { description: "Register" },
      403: { description: "NOT_CLASS_TEACHER" },
      404: { description: "CLASS_NOT_FOUND" },
      422: { description: "DATE_OUTSIDE_YEAR or INVALID_SESSION" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: ClassRegister }> => {
  const query = await getValidatedQuery(event, registerWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const register = await withTenant(db, query.tenant_id, tx =>
    loadClassRegister(
      tx,
      query.tenant_id,
      {
        institutionId: query.institution_id,
        classGroupId: query.class_group_id,
        date: query.date,
        session: query.session,
      },
      actorFrom(query),
      query.today,
    ));
  return classRegisterResponseSchema.parse({ data: register });
});
