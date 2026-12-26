import { intakeListResponseSchema, openIntakesQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listOpenIntakes } from "../../../../../queries/admissions/intakes";
import { toIntake } from "../../../../../utils/admissions";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["admissions"],
    summary: "Open intakes of every school",
    operationId: "listOpenIntakes",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, openIntakesQuerySchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, query.tenant_id, async tx =>
    (await listOpenIntakes(tx, query.tenant_id)).map(row => toIntake(row, [])));
  return intakeListResponseSchema.parse({ data });
});
