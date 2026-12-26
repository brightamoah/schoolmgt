import type { FamilyLearner, FamilyOverview, FamilyOverviewWithTenantQuery, GuardianRelationship } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { findOwnLearner, listGuardianLinks } from "../queries/student/family";
import { loadReportCard } from "./assessmentResults";
import { loadLearnerAttendance } from "./attendance";
import { loadLearnerAccount } from "./billing";
import { studentErrors } from "./errors";
import { photoVersion } from "./photos";

type FamilyLearnerRow = NonNullable<Awaited<ReturnType<typeof findOwnLearner>>>;

function toFamilyLearner(
  row: FamilyLearnerRow,
  relationship: GuardianRelationship | null,
  canSeeFees: boolean,
): FamilyLearner {
  return {
    id: row.id,
    institution_id: row.institutionId,
    name: `${row.firstName} ${row.lastName}`,
    admission_number: row.admissionNumber,
    class_name: row.enrolments[0]?.classGroup.name ?? null,
    photo_version: photoVersion(row.photoRef),
    relationship,
    can_see_fees: canSeeFees,
  };
}

/** Every learner the account may see. This is the only thing that gives families access. */
export async function loadFamilyLearners(db: DbClient, tenantId: string, userId: string): Promise<FamilyLearner[]> {
  const [guardianRows, own] = await Promise.all([
    listGuardianLinks(db, tenantId, userId),
    findOwnLearner(db, tenantId, userId),
  ]);
  const byId = new Map<string, FamilyLearner>();
  if (own) byId.set(own.id, toFamilyLearner(own, null, false));
  for (const link of guardianRows.flatMap(row => row.learnerLinks)) {
    const canSeeFees = link.isPrimary || link.isFeePayer || Boolean(byId.get(link.learner.id)?.can_see_fees);
    byId.set(link.learner.id, toFamilyLearner(link.learner, link.relationship, canSeeFees));
  }
  return [
    ...byId.values(),
  ].sort((a, b) => a.name.localeCompare(b.name));
}

/** Published results, attendance and (for those who pay) the fee account of one learner. */
export async function loadFamilyOverview(
  db: DbClient,
  learnerId: string,
  query: FamilyOverviewWithTenantQuery,
): Promise<FamilyOverview> {
  const tenantId = query.tenant_id;
  const learner = (await loadFamilyLearners(db, tenantId, query.user_id)).find(item => item.id === learnerId);
  // The same answer for "does not exist" and "not yours".
  if (!learner || learner.institution_id !== query.institution_id) throw studentErrors.learnerNotFound();

  const report = await loadReportCard(
    db,
    tenantId,
    learnerId,
    { ...query, published_only: true },
    { userId: query.user_id, scope: "assigned", canManage: false },
  );
  const attendance = await loadLearnerAttendance(db, tenantId, learnerId, {
    institution_id: query.institution_id,
    today: query.today,
  });
  const account = learner.can_see_fees
    ? await loadLearnerAccount(db, tenantId, learnerId, query)
    : null;

  return {
    learner,
    report: report.status === "published"
      ? report
      // Remarks are written before results are published: families must not see them early.
      : {
          ...report,
          remarks: {
            conduct: null,
            interest: null,
            class_teacher_remark: null,
            head_teacher_remark: null,
            updated_at: null,
          },
        },
    // Notes and reasons typed by staff are internal.
    attendance: {
      ...attendance,
      recent: attendance.recent.map(entry => ({ ...entry, note: null })),
    },
    account: account && {
      ...account,
      invoices: account.invoices.map(invoice => ({ ...invoice, cancel_reason: null })),
      payments: account.payments.map(payment => ({ ...payment, note: null, reversal_reason: null })),
    },
  };
}
