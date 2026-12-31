import { addTeachersRequestSchema, teacherListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "Create teacher profiles",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const input = await readValidatedBody(event, addTeachersRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return academicRequest(
    event,
    session.tenant.id,
    { method: "POST", path: "teachers", body: input },
    payload => teacherListResponseSchema.parse(payload),
  );
});
