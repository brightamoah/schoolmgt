import {
  educationLevelListResponseSchema,
  levelTemplateRequestSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "Apply education level template",
  },
});

/**
 * Creates an institution's first set of levels from the list the admin confirmed (suggested from
 * its education system and stages, then edited). academic-service refuses if levels already exist.
 */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const input = await readValidatedBody(event, levelTemplateRequestSchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, input.institution_id);

  return academicRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: "levels/template",
      body: { institution_id: institution.id, levels: input.levels },
    },
    payload => educationLevelListResponseSchema.parse(payload),
  );
});
