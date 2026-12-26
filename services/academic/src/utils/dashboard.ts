import type {
  AcademicSummary,
  AttendanceStatus,
  AttendanceTrendPoint,
  DashboardWithTenantQuery,
  LearnerBreakdown,
  SchoolDashboard,
} from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { addDays, summariseMarks } from "@athena/contracts";
import { countActiveClasses } from "../queries/academic/classes";
import { countOpenCourses } from "../queries/academic/courses";
import { countActiveLevels } from "../queries/academic/levels";
import { countOpenProgrammes } from "../queries/academic/programmes";
import { countYears, findActiveYear } from "../queries/academic/years";
import { countMarksByDate, listRegisterClasses } from "../queries/attendance/registers";
import { countEnrolledInYear, countEnrolmentsByLevel } from "../queries/student/enrolments";
import { countCurrentLearners, countCurrentLearnersBySex } from "../queries/student/learners";
import { loadAttendanceDay } from "./attendance";
import { loadBillingSummary } from "./billing";

type MarkRow = { date: string; status: AttendanceStatus; marks: number };

/** Turns per-day, per-status mark counts into chart points, oldest first; days without marks are left out. */
export function buildAttendanceTrend(rows: readonly MarkRow[]): AttendanceTrendPoint[] {
  const byDate = new Map<string, AttendanceStatus[]>();
  for (const row of rows) {
    const list = byDate.get(row.date) ?? [];
    for (let index = 0; index < row.marks; index++) list.push(row.status);
    byDate.set(row.date, list);
  }

  return [
    ...byDate.keys(),
  ].sort().map((date) => {
    const summary = summariseMarks(byDate.get(date) ?? []);
    return {
      date,
      attended: summary.attended,
      late: summary.counts.late,
      authorised: summary.authorised,
      unauthorised: summary.unauthorised,
      counted: summary.counted,
      rate: summary.rate,
    };
  });
}

/** Folds per-sex counts into the three dashboard buckets. */
export function sexBreakdown(rows: readonly { sex: "female" | "male" | null; count: number }[]) {
  const result = { female: 0, male: 0, unknown: 0 };
  for (const row of rows) result[row.sex ?? "unknown"] += row.count;
  return result;
}

/**
 * Every school section of the dashboard in one transaction. Sections the caller did not ask for are
 * null. Queries run one after another because a transaction holds one connection.
 */
export async function loadSchoolDashboard(db: DbClient, query: DashboardWithTenantQuery): Promise<SchoolDashboard> {
  const tenantId = query.tenant_id;
  const institutionId = query.institution_id;
  const needsYear = query.include_academics || query.include_learners;
  const activeYear = needsYear
    ? await findActiveYear(db, tenantId, institutionId, query.today)
    : null;

  let academics: AcademicSummary | null = null;
  if (query.include_academics) {
    academics = {
      active_year: activeYear
        ? { id: activeYear.id, name: activeYear.name, current_period: activeYear.periods[0]?.name ?? null }
        : null,
      years: await countYears(db, tenantId, institutionId),
      levels: await countActiveLevels(db, tenantId, institutionId),
      programmes: await countOpenProgrammes(db, tenantId, institutionId),
      courses: await countOpenCourses(db, tenantId, institutionId),
      classes: await countActiveClasses(db, tenantId, institutionId),
    };
  }

  let learners: LearnerBreakdown | null = null;
  if (query.include_learners) {
    const byLevel = activeYear
      ? await countEnrolmentsByLevel(db, tenantId, institutionId, activeYear.id)
      : [];
    learners = {
      active: await countCurrentLearners(db, tenantId, institutionId),
      enrolled: activeYear
        ? await countEnrolledInYear(db, tenantId, institutionId, activeYear.id)
        : 0,
      by_level: byLevel.map(row => ({
        level_id: row.levelId,
        name: row.name,
        sequence: row.sequence,
        count: row.count,
      })),
      by_sex: sexBreakdown(await countCurrentLearnersBySex(db, tenantId, institutionId)),
    };
  }

  let attendance: SchoolDashboard["attendance"] = null;
  if (query.include_attendance && query.actor_user_id && query.actor_scope) {
    const actor = {
      userId: query.actor_user_id,
      scope: query.actor_scope,
      canManage: query.actor_can_manage === true,
    };
    const day = await loadAttendanceDay(db, tenantId, institutionId, query.today, actor, query.today);

    // Teachers see the trend of their own classes only.
    let classIds: string[] | undefined;
    if (actor.scope === "assigned") {
      classIds = day.year
        ? (await listRegisterClasses(db, tenantId, day.year.id))
            .filter(item => item.teachers.some(teacher => teacher.userId === actor.userId))
            .map(item => item.id)
        : [];
    }

    const from = addDays(query.today, -(query.trend_days - 1));
    const rows = await countMarksByDate(db, tenantId, institutionId, from, query.today, classIds);
    attendance = {
      day,
      trend: buildAttendanceTrend(rows),
    };
  }

  const finance = query.include_finance && query.currency
    ? await loadBillingSummary(db, tenantId, {
        institution_id: institutionId,
        currency: query.currency,
        today: query.today,
      })
    : null;

  return {
    academics,
    learners,
    attendance,
    finance,
  };
}
