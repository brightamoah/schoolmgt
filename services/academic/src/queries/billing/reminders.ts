import type { DbClient } from "@athena/database";
import { feeReminders } from "@athena/database";

/** The learners of these invoices. */
export async function listInvoiceLearnerIds(db: DbClient, tenantId: string, institutionId: string, invoiceIds: string[]) {
  const rows = await db.query.invoices.findMany({
    where: {
      tenantId,
      institutionId,
      id: { in: invoiceIds },
    },
    columns: { learnerId: true },
  });
  return [
    ...new Set(rows.map(row => row.learnerId)),
  ];
}

/** Everything these learners were billed and did not cancel, with who pays for them. */
export async function listOpenInvoices(db: DbClient, tenantId: string, institutionId: string, learnerIds: string[], currency: string) {
  if (learnerIds.length === 0) return [];
  return db.query.invoices.findMany({
    where: {
      tenantId,
      institutionId,
      learnerId: { in: learnerIds },
      status: "issued",
      currency,
    },
    columns: {
      learnerId: true,
      totalMinor: true,
      paidMinor: true,
      dueOn: true,
    },
    with: {
      learner: {
        columns: { firstName: true, lastName: true },
        with: {
          guardianLinks: {
            columns: { isPrimary: true, isFeePayer: true },
            with: {
              guardian: {
                columns: { email: true, firstName: true, lastName: true },
              },
            },
          },
        },
      },
    },
  });
}

export async function listRemindedSince(db: DbClient, tenantId: string, learnerIds: string[], since: Date) {
  if (learnerIds.length === 0) return new Set<string>();
  const rows = await db.query.feeReminders.findMany({
    where: {
      tenantId,
      learnerId: { in: learnerIds },
      sentAt: { gt: since },
    },
    columns: { learnerId: true },
  });
  return new Set(rows.map(row => row.learnerId));
}

export async function insertReminders(db: DbClient, rows: (typeof feeReminders.$inferInsert)[]) {
  await db.insert(feeReminders).values(rows);
}

/** Everyone who looks after these learners and has an email address. */
export async function listGuardiansOf(db: DbClient, tenantId: string, learnerIds: string[]) {
  if (learnerIds.length === 0) return [];
  return db.query.learnerGuardians.findMany({
    where: {
      tenantId,
      learnerId: { in: learnerIds },
      guardian: {
        email: { isNotNull: true },
      },
    },
    columns: { learnerId: true, isPrimary: true, isFeePayer: true },
    with: {
      guardian: {
        columns: {
          email: true,
          firstName: true,
          lastName: true,
          userId: true,
        },
      },
    },
  });
}
