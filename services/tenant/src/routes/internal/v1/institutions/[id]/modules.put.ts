import type { InstitutionResponse } from "@athena/contracts";
import { idParamsSchema, institutionResponseSchema, moduleKeySchema, setSchoolModulesWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { findInstitution, lockInstitution, setDisabledModules } from "../../../../../queries/tenant/institutions";
import { getDatabase } from "../../../../../utils/db";
import { institutionNotFound, moduleNotAllowed, toInstitutionDto } from "../../../../../utils/institutions";

defineRouteMeta({
  openAPI: {
    tags: ["institutions"],
    summary: "Switch parts of the system on or off for a school",
    description: "`modules` lists what is on. Nothing is deleted: records return when the module is switched on again.",
    operationId: "setSchoolModules",
    responses: {
      200: { description: "Changed" },
      404: { description: "INSTITUTION_NOT_FOUND" },
      409: { description: "MODULE_NOT_ALLOWED" },
    },
  },
});

export default defineHandler(async (event): Promise<InstitutionResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { tenant_id: tenantId, modules } = await readValidatedBody(event, setSchoolModulesWithTenantRequestSchema.parse);

  const updated = await withTenant(getDatabase(event), tenantId, async (tx) => {
    if (!await lockInstitution(tx, tenantId, id)) throw institutionNotFound();
    const school = await findInstitution(tx, tenantId, id);
    const blocked = school?.tenant?.blockedModules ?? [];
    if (modules.some(key => blocked.includes(key))) throw moduleNotAllowed();

    // What is not allowed keeps the school's own choice for when it is allowed again.
    await setDisabledModules(tx, tenantId, id, moduleKeySchema.options.filter(key => (blocked.includes(key)
      ? school?.disabledModules.includes(key)
      : !modules.includes(key))));
    return findInstitution(tx, tenantId, id);
  });
  if (!updated) throw institutionNotFound();
  return institutionResponseSchema.parse({
    data: toInstitutionDto(updated),
  });
});
