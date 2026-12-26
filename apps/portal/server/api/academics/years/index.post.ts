import {
  academicYearResponseSchema,
  createAcademicYearRequestSchema,
} from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const input = await readValidatedBody(event, createAcademicYearRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return academicRequest(
    event,
    session.tenant.id,
    { method: "POST", path: "years", body: input },
    payload => academicYearResponseSchema.parse(payload),
  );
});
