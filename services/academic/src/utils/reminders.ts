import type { FeeReminder } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { REMINDER_PAUSE_DAYS } from "@athena/contracts";
import { listInvoiceLearnerIds, listOpenInvoices, listRemindedSince } from "../queries/billing/reminders";

type Scope = { tenantId: string; institutionId: string; currency: string };

/**
 * One reminder per learner behind the chosen invoices, for the whole balance. Goes to the guardians who
 * pay, or else the primary contact.
 */
export async function prepareReminders(db: DbClient, { tenantId, institutionId, currency }: Scope, invoiceIds: string[]) {
  const learnerIds = await listInvoiceLearnerIds(db, tenantId, institutionId, invoiceIds);
  const since = new Date(Date.now() - REMINDER_PAUSE_DAYS * 86_400_000);
  const reminded = await listRemindedSince(db, tenantId, learnerIds, since);
  const byLearner = new Map<string, FeeReminder>();

  for (const row of await listOpenInvoices(db, tenantId, institutionId, learnerIds, currency)) {
    const owed = row.totalMinor - row.paidMinor;
    if (owed <= 0 || reminded.has(row.learnerId)) continue;
    const known = byLearner.get(row.learnerId);
    if (known) {
      known.balance_minor += owed;
      if (row.dueOn < known.due_on) known.due_on = row.dueOn;
      continue;
    }
    const links = row.learner.guardianLinks.filter(link => link.guardian.email);
    const payers = links.filter(link => link.isFeePayer);
    const chosen = payers.length > 0
      ? payers
      : links.filter(link => link.isPrimary);
    byLearner.set(row.learnerId, {
      learner_id: row.learnerId,
      learner_name: `${row.learner.firstName} ${row.learner.lastName}`,
      balance_minor: owed,
      currency,
      due_on: row.dueOn,
      recipients: chosen.map(({ guardian }) => ({
        email: guardian.email!,
        name: `${guardian.firstName} ${guardian.lastName}`,
      })),
    });
  }
  const reminders = [
    ...byLearner.values(),
  ].filter(item => item.recipients.length > 0);
  return { reminders, skipped: learnerIds.length - reminders.length };
}
