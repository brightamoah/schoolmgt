import type { FeesPackPage } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { BALANCES_PER_ANSWER } from "@athena/contracts";
import { listBalances } from "../queries/billing/accounts";
import { toBilledLearner } from "./billing";

/** What a device keeps to receive payments without internet: who owes what, as of now. */
export async function loadFeesPage(
  db: DbClient,
  input: { tenant_id: string; institution_id: string; currency: string; after?: string | undefined },
): Promise<FeesPackPage> {
  const rows = await listBalances(db, input.tenant_id, input.institution_id, input.currency, {
    after: input.after,
    limit: BALANCES_PER_ANSWER + 1,
  });
  const shown = rows.slice(0, BALANCES_PER_ANSWER);
  return {
    institution_id: input.institution_id,
    currency: input.currency,
    as_of: new Date().toISOString(),
    next: rows.length > shown.length
      ? shown.at(-1)!.learner.id
      : null,
    learners: shown.map(row => ({
      ...toBilledLearner(row.learner),
      owed_minor: row.owedMinor,
      credit_minor: Math.max(0, row.creditMinor),
    })),
  };
}
