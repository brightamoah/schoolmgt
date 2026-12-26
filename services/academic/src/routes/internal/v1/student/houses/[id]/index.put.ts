import type { House } from "@athena/contracts";
import { houseResponseSchema, idParamsSchema, updateHouseWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { countHouseLearners, updateHouse } from "../../../../../../queries/student/houses";
import { getDatabase } from "../../../../../../utils/db";
import { rethrowStudentUnique, studentErrors } from "../../../../../../utils/errors";
import { toHouse } from "../../../../../../utils/studentMappers";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Update a house",
    description: "Renames a house, changes its code or (de)activates it.",
    operationId: "updateHouse",
    responses: {
      200: { description: "House updated" },
      404: { description: "HOUSE_NOT_FOUND" },
      409: { description: "CODE_TAKEN" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: House }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateHouseWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  try {
    const house = await withTenant(db, tenantId, async (tx) => {
      const row = await updateHouse(tx, tenantId, id, {
        code: input.code,
        name: input.name,
        isActive: input.is_active,
      });
      if (!row) throw studentErrors.houseNotFound();
      return toHouse({ ...row, learnerCount: await countHouseLearners(tx, tenantId, id) });
    });
    return houseResponseSchema.parse({ data: house });
  }
  catch (error) {
    rethrowStudentUnique(error);
  }
});
