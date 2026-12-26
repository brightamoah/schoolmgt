import type { House } from "@athena/contracts";
import { houseListQuerySchema, houseListResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listHouses } from "../../../../../queries/student/houses";
import { getDatabase } from "../../../../../utils/db";
import { toHouse } from "../../../../../utils/studentMappers";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "List houses",
    description: "Boarding and sports houses of an institution by name, with their current learner counts.",
    operationId: "listHouses",
    responses: {
      200: { description: "Houses" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: House[] }> => {
  const query = await getValidatedQuery(event, houseListQuerySchema.parse);
  const db = getDatabase(event);

  const rows = await withTenant(db, query.tenant_id, tx => listHouses(tx, query.tenant_id, query.institution_id));
  return houseListResponseSchema.parse({
    data: rows.map(toHouse),
  });
});
