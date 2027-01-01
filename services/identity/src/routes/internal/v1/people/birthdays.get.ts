import { birthdayIn, birthdayKeys, birthdayListResponseSchema, staffBirthdayQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listStaffBirthdays } from "../../../../queries/identity/memberships";
import { requirePermission, requireSessionUser } from "../../../../utils/accountSession";
import { getDatabase } from "../../../../utils/db";
import { rolesForGroup } from "../../../../utils/people";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Birthdays of a school's staff between two dates",
    description: "The day only. The year of birth never leaves this service here.",
    operationId: "listStaffBirthdays",
    responses: {
      200: { description: "Birthdays" },
      401: { description: "Session is invalid" },
      403: { description: "FORBIDDEN" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, staffBirthdayQuerySchema.parse);
  const rows = await withTenant(getDatabase(event), query.tenant_id, async (tx) => {
    const { permissions } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    requirePermission(permissions, "organisation.view");
    return listStaffBirthdays(tx, {
      tenantId: query.tenant_id,
      institutionId: query.institution_id,
      roles: rolesForGroup("staff") ?? [],
      days: birthdayKeys(query.from, query.to),
    });
  });

  return birthdayListResponseSchema.parse({
    data: rows.flatMap((row) => {
      const date = row.dateOfBirth && birthdayIn(row.dateOfBirth, query.from, query.to);
      return date && row.user
        ? [
            {
              kind: "staff",
              id: row.userId,
              name: row.user.name,
              date,
            },
          ]
        : [];
    }),
  });
});
