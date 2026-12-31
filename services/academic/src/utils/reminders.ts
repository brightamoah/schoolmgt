import type { FeeReminder, MailRecipient } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { REMINDER_PAUSE_DAYS } from "@athena/contracts";
import { listGuardiansOf, listInvoiceLearnerIds, listOpenInvoices, listRemindedSince } from "../queries/billing/reminders";

/**
 * Who gets mail about a learner's fees: the guardians who pay, else the primary contact, else anyone with an
 * address, so a family is only left out when nobody can be reached. One email per address.
 */
export function whoPays<T extends { isPrimary: boolean; isFeePayer: boolean; guardian: { email: string | null } }>(links: T[]): T[] {
  const reachable = [
    ...new Map(links.filter(link => link.guardian.email).map(link => [
      link.guardian.email!.toLowerCase(),
      link,
    ])).values(),
  ];
  const payers = reachable.filter(link => link.isFeePayer);
  if (payers.length > 0) return payers;
  const primary = reachable.filter(link => link.isPrimary);
  return primary.length > 0
    ? primary
    : reachable;
}

/** Who gets the invoices and receipts of each learner by email, see `whoPays`. */
export async function loadFeeRecipients(db: DbClient, tenantId: string, learnerIds: string[]): Promise<Map<string, MailRecipient[]>> {
  const links = await listGuardiansOf(db, tenantId, learnerIds);
  const byLearner = Map.groupBy(links.flatMap(link => link.guardian
    ? [
        { ...link, guardian: link.guardian },
      ]
    : []), link => link.learnerId);
  return new Map([...byLearner].map(([learnerId, known]) => [
    learnerId,
    whoPays(known).map(({ guardian }) => ({
      email: guardian.email!,
      name: `${guardian.firstName} ${guardian.lastName}`,
      has_access: guardian.userId !== null,
    })),
  ]));
}

type Scope = { tenantId: string; institutionId: string; currency: string };

/**
 * One reminder per learner behind the chosen invoices, for the whole balance. Goes to the guardians who
 * pay, see `whoPays`.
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
    const chosen = whoPays(row.learner.guardianLinks);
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
