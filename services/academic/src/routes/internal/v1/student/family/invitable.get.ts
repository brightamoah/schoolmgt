import { audienceWithTenantQuerySchema, invitableGuardiansResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listInvitableGuardians } from "../../../../../queries/student/invitable";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["family"],
    summary: "Guardians a bulk invitation would reach",
    operationId: "listInvitableGuardians",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, audienceWithTenantQuerySchema.parse);
  const rows = await withTenant(getDatabase(event), query.tenant_id, tx => listInvitableGuardians(tx, query));
  return invitableGuardiansResponseSchema.parse({
    data: rows.map(row => ({
      id: row.id,
      name: `${row.firstName} ${row.lastName}`,
      email: row.email,
      has_access: row.userId !== null,
      learners: row.learnerLinks.flatMap(({ learner }) => learner?.status === "active"
        ? [`${learner.firstName} ${learner.lastName}`]
        : []),
    })),
  });
});
