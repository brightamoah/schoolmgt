import type { GuardianMatch } from "@athena/contracts";
import { guardianLookupQuerySchema, guardianMatchListResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { findGuardiansByPhone } from "../../../../../queries/student/guardians";
import { getDatabase } from "../../../../../utils/db";
import { toGuardianMatch } from "../../../../../utils/studentMappers";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Find guardians by phone",
    description: "Guardians whose phone (E.164) matches, with the learners they already look after, so siblings share one guardian record.",
    operationId: "lookupGuardians",
    responses: {
      200: { description: "Matching guardians" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: GuardianMatch[] }> => {
  const query = await getValidatedQuery(event, guardianLookupQuerySchema.parse);
  const db = getDatabase(event);

  const rows = await withTenant(db, query.tenant_id, tx => findGuardiansByPhone(tx, query.tenant_id, query.phone));
  return guardianMatchListResponseSchema.parse({
    data: rows.map(toGuardianMatch),
  });
});
