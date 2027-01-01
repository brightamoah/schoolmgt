import type { InstitutionResponse } from "@athena/contracts";
import { institutionResponseSchema, institutionWithTenantInputSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { assignFirstSchool, findInstitution, insertCampus, insertInstitution } from "../../../../queries/tenant/institutions";
import { lockTenant } from "../../../../queries/tenant/tenants";
import { getDatabase } from "../../../../utils/db";
import {
  institutionNotFound,
  MAIN_CAMPUS_DEFAULTS,
  mapCodeConflict,
  startingModules,
  toInstitutionDto,
  toInstitutionValues,
} from "../../../../utils/institutions";
import { tenantNotFound } from "../../../../utils/tenantSettings";

defineRouteMeta({
  openAPI: {
    tags: ["institutions"],
    summary: "Create an institution",
    description: "Creates the institution and its main campus in one transaction.",
    operationId: "createInstitution",
    responses: {
      201: { description: "Institution created" },
      404: { description: "TENANT_NOT_FOUND" },
      409: { description: "CODE_TAKEN" },
    },
  },
});

export default defineHandler(async (event): Promise<InstitutionResponse> => {
  const { tenant_id: tenantId, ...input } = await readValidatedBody(
    event,
    institutionWithTenantInputSchema.parse,
  );

  const created = await withTenant(getDatabase(event), tenantId, async (tx) => {
    const tenant = await lockTenant(tx, tenantId);
    if (!tenant || tenant.status === "deleted") throw tenantNotFound();

    const institution = await insertInstitution(tx, tenantId, {
      ...toInstitutionValues(input),
      ...startingModules(input),
    });
    await assignFirstSchool(tx, tenantId, institution.id);
    await insertCampus(tx, tenantId, institution.id, MAIN_CAMPUS_DEFAULTS);
    return findInstitution(tx, tenantId, institution.id);
  }).catch(mapCodeConflict);

  if (!created) throw institutionNotFound();
  event.res.status = 201;
  return institutionResponseSchema.parse({
    data: toInstitutionDto(created),
  });
});
