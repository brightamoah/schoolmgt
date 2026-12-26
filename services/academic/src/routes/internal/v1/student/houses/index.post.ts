import type { House } from "@athena/contracts";
import { createHouseWithTenantRequestSchema, houseListResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { insertHouses, takenHouseCodes } from "../../../../../queries/student/houses";
import { getDatabase } from "../../../../../utils/db";
import { assertCodesFree, rethrowStudentUnique } from "../../../../../utils/errors";
import { toHouse } from "../../../../../utils/studentMappers";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Create houses",
    description: "Adds one or more houses to an institution, all of them or none.",
    operationId: "createHouse",
    responses: {
      201: { description: "House created" },
      409: { description: "CODES_TAKEN or CODE_TAKEN" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: House[] }> => {
  const input = await readValidatedBody(event, createHouseWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const { tenant_id: tenantId, institution_id: institutionId, items } = input;

  try {
    const rows = await withTenant(db, tenantId, async (tx) => {
      assertCodesFree(await takenHouseCodes(tx, tenantId, institutionId, items.map(item => item.code)));
      return insertHouses(tx, items.map(item => ({
        tenantId,
        institutionId,
        code: item.code,
        name: item.name,
        isActive: item.is_active,
      })));
    });

    event.res.status = 201;
    return houseListResponseSchema.parse({
      data: rows.map(row => toHouse({ ...row, learnerCount: 0 })),
    });
  }
  catch (error) {
    rethrowStudentUnique(error);
  }
});
