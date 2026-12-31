import {
  programmeListResponseSchema,
  programmeTemplateRequestSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "Apply programme template",
  },
});

/** Creates suggested programmes (for example the Ghana SHS electives); existing codes are skipped. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const input = await readValidatedBody(event, programmeTemplateRequestSchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, input.institution_id);

  return academicRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: "programmes/template",
      body: { institution_id: institution.id, programmes: input.programmes },
    },
    payload => programmeListResponseSchema.parse(payload),
  );
});
