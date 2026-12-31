import type { InstitutionResponse } from "@athena/contracts";
import { institutionResponseSchema, institutionWithTenantInputSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { assignFirstSchool, insertCampus, insertInstitution } from "../../../../queries/tenant/institutions";
import { lockTenant } from "../../../../queries/tenant/tenants";
import { getDatabase } from "../../../../utils/db";
import {
  MAIN_CAMPUS_DEFAULTS,
  mapCodeConflict,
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

    const institution = await insertInstitution(tx, tenantId, toInstitutionValues(input));
    await assignFirstSchool(tx, tenantId, institution.id);
    const campus = await insertCampus(tx, tenantId, institution.id, MAIN_CAMPUS_DEFAULTS);
    return {
      ...institution,
      campuses: [campus],
    };
  }).catch(mapCodeConflict);

  event.res.status = 201;
  return institutionResponseSchema.parse({
    data: toInstitutionDto(created),
  });
});
