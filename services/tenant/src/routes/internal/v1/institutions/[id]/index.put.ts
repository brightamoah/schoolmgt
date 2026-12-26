import type { InstitutionResponse } from "@athena/contracts";
import {
  idParamsSchema,
  institutionResponseSchema,
  institutionWithTenantInputSchema,
} from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import {
  countOtherActiveInstitutions,
  findInstitution,
  lockInstitution,
  updateInstitution,
} from "../../../../../queries/tenant/institutions";
import { lockTenant } from "../../../../../queries/tenant/tenants";
import { getDatabase } from "../../../../../utils/db";
import {
  institutionNotFound,
  lastActiveInstitution,
  mapCodeConflict,
  toInstitutionDto,
  toInstitutionValues,
  wouldDeactivateLastInstitution,
} from "../../../../../utils/institutions";

defineRouteMeta({
  openAPI: {
    tags: ["institutions"],
    summary: "Update an institution",
    description: "Replaces the institution profile. The tenant must keep at least one active institution.",
    operationId: "updateInstitution",
    responses: {
      200: { description: "Institution updated" },
      404: { description: "INSTITUTION_NOT_FOUND" },
      409: { description: "CODE_TAKEN or LAST_ACTIVE_INSTITUTION" },
    },
  },
});

export default defineHandler(async (event): Promise<InstitutionResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { tenant_id: tenantId, ...input } = await readValidatedBody(
    event,
    institutionWithTenantInputSchema.parse,
  );

  const updated = await withTenant(getDatabase(event), tenantId, async (tx) => {
    // Serialize institution writes per tenant so the "last active" check cannot race.
    await lockTenant(tx, tenantId);
    const current = await lockInstitution(tx, tenantId, id);
    if (!current) throw institutionNotFound();

    if (current.status === "active" && input.status !== "active") {
      const otherActive = await countOtherActiveInstitutions(tx, tenantId, id);
      if (wouldDeactivateLastInstitution(current.status, input.status, otherActive)) {
        throw lastActiveInstitution();
      }
    }

    await updateInstitution(tx, tenantId, id, toInstitutionValues(input));
    return findInstitution(tx, tenantId, id);
  }).catch(mapCodeConflict);

  if (!updated) throw institutionNotFound();
  return institutionResponseSchema.parse({
    data: toInstitutionDto(updated),
  });
});
