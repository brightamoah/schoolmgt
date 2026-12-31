import { guardianContactsRequestSchema, guardianContactsResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { listGuardianContacts, schoolsOf } from "../../../../../queries/student/family";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["family"],
    summary: "Names, addresses and accounts of guardians",
    operationId: "listGuardianContacts",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, guardianContactsRequestSchema.parse);
  const rows = await withTenant(getDatabase(event), input.tenant_id, tx =>
    listGuardianContacts(tx, input.tenant_id, input.guardian_ids));
  return guardianContactsResponseSchema.parse({
    data: rows.map(row => ({
      id: row.id,
      name: `${row.firstName} ${row.lastName}`,
      email: row.email,
      user_id: row.userId,
      institution_ids: schoolsOf(row),
    })),
  });
});
