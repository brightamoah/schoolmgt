import type { Campus } from "@athena/contracts";
import { campusResponseSchema, campusWithTenantInputSchema, idParamsSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { clearMainCampus, insertCampus, lockInstitution } from "../../../../../../queries/tenant/institutions";
import { getDatabase } from "../../../../../../utils/db";
import {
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
    summary: "Add a campus",
    description: "Adds a campus to the institution. Marking it main moves the main flag to it.",
    operationId: "createCampus",
    responses: {
      201: { description: "Campus created" },
      404: { description: "INSTITUTION_NOT_FOUND" },
      409: { description: "CODE_TAKEN or MAIN_CAMPUS_INACTIVE" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Campus }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { tenant_id: tenantId, ...input } = await readValidatedBody(
    event,
    campusWithTenantInputSchema.parse,
  );

  const violation = checkCampusChange(null, { isMain: input.is_main, status: input.status });
  if (violation) throw campusRuleError(violation);

  const campus = await withTenant(getDatabase(event), tenantId, async (tx) => {
    const institution = await lockInstitution(tx, tenantId, id);
    if (!institution) throw institutionNotFound();

    if (input.is_main) await clearMainCampus(tx, tenantId, id);
    return insertCampus(tx, tenantId, id, toCampusValues(input));
  }).catch(mapCodeConflict);

  event.res.status = 201;
  return campusResponseSchema.parse({
    data: toCampusDto(campus),
  });
});
