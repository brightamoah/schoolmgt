import type { Campus } from "@athena/contracts";
import { campusParamsSchema, campusResponseSchema, campusWithTenantInputSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import {
  clearMainCampus,
  findCampus,
  lockInstitution,
  updateCampus,
} from "../../../../../../queries/tenant/institutions";
import { getDatabase } from "../../../../../../utils/db";
import {
  campusNotFound,
  campusRuleError,
  checkCampusChange,
  institutionNotFound,
  mapCodeConflict,
  toCampusDto,
  toCampusValues,
} from "../../../../../../utils/institutions";

defineRouteMeta({
  openAPI: {
    tags: ["institutions"],
    summary: "Update a campus",
    description:
      "Replaces the campus profile. Marking it main moves the main flag to it; the main campus must stay active.",
    operationId: "updateCampus",
    responses: {
      200: { description: "Campus updated" },
      404: { description: "INSTITUTION_NOT_FOUND or CAMPUS_NOT_FOUND" },
      409: { description: "CODE_TAKEN, MAIN_CAMPUS_INACTIVE or MAIN_CAMPUS_REQUIRED" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Campus }> => {
  const { id, campus_id: campusId } = await getValidatedRouterParams(event, campusParamsSchema.parse);
  const { tenant_id: tenantId, ...input } = await readValidatedBody(
    event,
    campusWithTenantInputSchema.parse,
  );

  const campus = await withTenant(getDatabase(event), tenantId, async (tx) => {
    const institution = await lockInstitution(tx, tenantId, id);
    if (!institution) throw institutionNotFound();

    const current = await findCampus(tx, tenantId, id, campusId);
    if (!current) throw campusNotFound();

    const violation = checkCampusChange(current, { isMain: input.is_main, status: input.status });
    if (violation) throw campusRuleError(violation);

    if (input.is_main && !current.isMain) await clearMainCampus(tx, tenantId, id, campusId);

    const updated = await updateCampus(tx, tenantId, id, campusId, toCampusValues(input));
    if (!updated) throw campusNotFound();
    return updated;
  }).catch(mapCodeConflict);

  return campusResponseSchema.parse({
    data: toCampusDto(campus),
  });
});
