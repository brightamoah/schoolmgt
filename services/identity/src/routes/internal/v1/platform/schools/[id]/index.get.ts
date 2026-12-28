import { consoleSessionSchema, idParamsSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { findSchool } from "../../../../../../queries/tenant/schools";
import { requireOperator } from "../../../../../../utils/console";
import { getDatabase } from "../../../../../../utils/db";
import { schoolNotFound, toSchoolDetails } from "../../../../../../utils/platform";

defineRouteMeta({
  openAPI: {
    tags: ["platform"],
    summary: "A school and the state of its first administrator",
    operationId: "getSchool",
    responses: {
      200: { description: "Success" },
      401: { description: "CONSOLE_SESSION_INVALID" },
      404: { description: "SCHOOL_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, consoleSessionSchema.parse);
  const db = getDatabase(event);
  await requireOperator(db, query.session_id);

  const data = await withTenant(db, id, async (tx) => {
    const school = await findSchool(tx, id);
    if (!school) throw schoolNotFound();
    return toSchoolDetails(tx, school);
  });
  return { data };
});
