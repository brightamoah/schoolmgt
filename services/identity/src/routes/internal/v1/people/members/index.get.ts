import type { MemberListResponse } from "@athena/contracts";
import { memberListWithSessionQuerySchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { countMembers, listMembers } from "../../../../../queries/identity/memberships";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { rolesForGroup, toContainsPattern, toMember } from "../../../../../utils/people";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Members of the tenant",
    description: "Paginated people directory filtered by group, status and a name or email search.",
    operationId: "listMembers",
    responses: {
      200: { description: "Members" },
      401: { description: "Session is invalid" },
      403: { description: "FORBIDDEN: the role cannot view people" },
    },
  },
});

export default defineHandler(async (event): Promise<MemberListResponse> => {
  const query = await getValidatedQuery(event, memberListWithSessionQuerySchema.parse);
  const db = getDatabase(event);

  const filter = {
    tenantId: query.tenant_id,
    roles: rolesForGroup(query.group),
    status: query.status,
    searchPattern: toContainsPattern(query.search),
  };

  const { rows, total } = await withTenant(db, query.tenant_id, async (tx) => {
    const { permissions } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    requirePermission(permissions, "people.view");

    // Sequential: queries in one transaction share a single connection.
    const rows = await listMembers(tx, filter, {
      limit: query.page_size,
      offset: (query.page - 1) * query.page_size,
    });
    const total = await countMembers(tx, filter);
    return { rows, total };
  });

  return {
    data: rows.flatMap((row) => {
      const member = toMember(row);
      return member
        ? [member]
        : [];
    }),
    meta: { total, page: query.page, page_size: query.page_size },
  };
});
