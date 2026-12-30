import type { Teacher } from "@athena/contracts";
import { addTeachersWithTenantRequestSchema, teacherListResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { insertTeachers } from "../../../../../queries/academic/teachers";
import { getDatabase } from "../../../../../utils/db";
import { loadTeachers } from "../../../../../utils/teachers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Add teachers",
    description: "Marks staff as teachers of a school, so they can be given classes, subjects and lessons.",
    operationId: "addTeachers",
    responses: {
      201: { description: "Every teacher of the school" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Teacher[] }> => {
  const input = await readValidatedBody(event, addTeachersWithTenantRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    await insertTeachers(tx, input.tenant_id, input.institution_id, input.user_ids);
    return loadTeachers(tx, input.tenant_id, input.institution_id);
  });
  event.res.status = 201;
  return teacherListResponseSchema.parse({ data });
});
