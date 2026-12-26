import {
  createInstitutionRequestSchema,
  educationLevelListResponseSchema,
  institutionResponseSchema,
  programmeListResponseSchema,
} from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

/**
 * Creates the institution (with its main campus) in tenant-service, then asks academic-service to
 * create the levels and programmes the admin confirmed. Those steps are best effort: the
 * institution exists either way, and the response says what still needs doing in Academics.
 */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");
  const { levels, programmes, ...input } = await readValidatedBody(
    event,
    createInstitutionRequestSchema.parse,
  );

  const created = await callService(
    event,
    "TENANT",
    "/internal/v1/institutions",
    {
      method: "POST",
      body: { ...input, tenant_id: session.tenant.id },
    },
    payload => institutionResponseSchema.parse(payload),
  );
  forgetInstitutions(session.tenant.id);

  let levelsCreated = levels.length === 0;
  if (levels.length > 0) {
    try {
      await academicRequest(
        event,
        session.tenant.id,
        {
          method: "POST",
          path: "levels/template",
          body: { institution_id: created.data.id, levels },
        },
        payload => educationLevelListResponseSchema.parse(payload),
      );
      levelsCreated = true;
    }
    catch (error) {
      console.error("[portal] levels for a new institution failed", error);
    }
  }

  let programmesCreated = programmes.length === 0;
  if (programmes.length > 0) {
    try {
      await academicRequest(
        event,
        session.tenant.id,
        {
          method: "POST",
          path: "programmes/template",
          body: { institution_id: created.data.id, programmes },
        },
        payload => programmeListResponseSchema.parse(payload),
      );
      programmesCreated = true;
    }
    catch (error) {
      console.error("[portal] programmes for a new institution failed", error);
    }
  }

  if (!levelsCreated) setToast(event, "without_levels", { kind: "warning" });
  else if (!programmesCreated) setToast(event, "without_programmes", { kind: "warning" });
  return { data: created.data, levels_created: levelsCreated, programmes_created: programmesCreated };
});
