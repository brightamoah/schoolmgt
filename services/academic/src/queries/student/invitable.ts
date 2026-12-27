import type { AudienceWithTenantQuery } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { INVITABLE_LIMIT } from "@athena/contracts";
import { audienceCondition } from "./audience";

/** The guardians of the learners a bulk invitation covers, each once, with the learners they look after. */
export async function listInvitableGuardians(db: DbClient, query: AudienceWithTenantQuery) {
  return db.query.guardians.findMany({
    where: {
      tenantId: query.tenant_id,
      learnerLinks: {
        learner: {
          RAW: table => audienceCondition(db, table, query),
        },
      },
    },
    columns: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      userId: true,
    },
    orderBy: { lastName: "asc", firstName: "asc", id: "asc" },
    limit: INVITABLE_LIMIT,
    with: {
      learnerLinks: {
        columns: {},
        with: {
          learner: {
            columns: { firstName: true, lastName: true, status: true },
          },
        },
      },
    },
  });
}
