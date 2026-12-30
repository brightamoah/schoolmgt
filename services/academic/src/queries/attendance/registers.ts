import type { AbsenceReason, AttendanceStatus, RegisterSession } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { attendanceCorrections, attendanceRecords, registers } from "@athena/database";
import { and, count, eq, gte, inArray, lte, sql } from "drizzle-orm";

const rosterLearnerColumns = {
  id: true,
  admissionNumber: true,
  firstName: true,
  middleName: true,
  lastName: true,
  preferredName: true,
  sex: true,
  status: true,
} as const;

type NamedLearner = { lastName: string; firstName: string; admissionNumber: string };

function compareLearners(a: NamedLearner, b: NamedLearner): number {
  return a.lastName.localeCompare(b.lastName)
    || a.firstName.localeCompare(b.firstName)
    || a.admissionNumber.localeCompare(b.admissionNumber);
}

/** Active classes of a year (or only a teacher's own) with their teachers and level, ordered like the Classes page. */
export async function listRegisterClasses(db: DbClient, tenantId: string, academicYearId: string, teacherId?: string) {
  const rows = await db.query.classGroups.findMany({
    where: {
      tenantId,
      academicYearId,
      status: "active",
      ...(teacherId
        ? {
            teachers: { userId: teacherId },
          }
        : {}),
    },
    columns: {
      id: true,
      name: true,
      code: true,
      institutionId: true,
    },
    with: {
      teachers: {
        columns: { userId: true },
      },
      level: {
        columns: { name: true, sequence: true },
      },
    },
  });

  return rows.sort((a, b) => {
    const aSeq = a.level?.sequence ?? Number.MAX_SAFE_INTEGER;
    const bSeq = b.level?.sequence ?? Number.MAX_SAFE_INTEGER;
    return aSeq - bSeq || a.name.localeCompare(b.name, undefined, { numeric: true });
  });
}

/** A class with what a register needs: its year, level, status and teachers. */
export async function findRegisterClass(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.classGroups.findFirst({
    where: { tenantId, id },
    columns: {
      id: true,
      name: true,
      institutionId: true,
      academicYearId: true,
      status: true,
    },
    with: {
      teachers: {
        columns: { userId: true },
      },
      level: {
        columns: { name: true },
      },
    },
  });
  return row ?? null;
}

/**
 * Learners in the given classes on `date`: enrolled on or before the date and not left by then.
 * A learner who left on the date itself is no longer on that day's register. Includes past
 * enrolments, so old registers keep the learners who were there at the time.
 */
export async function listRosterOn(db: DbClient, tenantId: string, classGroupIds: string[], date: string) {
  if (classGroupIds.length === 0) return [];
  const rows = await db.query.enrolments.findMany({
    where: {
      tenantId,
      classGroupId: { in: classGroupIds },
      enrolledOn: { lte: date },
      OR: [
        {
          leftOn: { isNull: true },
        },
        {
          leftOn: { gt: date },
        },
      ],
    },
    columns: { classGroupId: true, learnerId: true },
    with: {
      learner: { columns: rosterLearnerColumns },
    },
  });

  return rows.sort((a, b) => compareLearners(a.learner, b.learner));
}

export type RosterOnRow = Awaited<ReturnType<typeof listRosterOn>>[number];

/** The registers of the given classes on one day, with each mark's status (for counts). */
export async function listRegistersOn(db: DbClient, tenantId: string, classGroupIds: string[], date: string) {
  if (classGroupIds.length === 0) return [];
  return db.query.registers.findMany({
    where: {
      tenantId,
      classGroupId: { in: classGroupIds },
      date,
    },
    columns: {
      id: true,
      classGroupId: true,
      session: true,
      status: true,
      submittedAt: true,
    },
    with: {
      records: {
        columns: { learnerId: true, status: true },
      },
    },
  });
}

/** Everyone who is in the given classes on any day between two dates, ordered like a register. */
export async function listRosterBetween(
  db: DbClient,
  tenantId: string,
  classGroupIds: string[],
  range: { from: string; to: string },
) {
  if (classGroupIds.length === 0) return [];
  const rows = await db.query.enrolments.findMany({
    where: {
      tenantId,
      classGroupId: { in: classGroupIds },
      enrolledOn: { lte: range.to },
      OR: [
        {
          leftOn: { isNull: true },
        },
        {
          leftOn: { gt: range.from },
        },
      ],
    },
    columns: { classGroupId: true, enrolledOn: true, leftOn: true },
    with: {
      learner: { columns: rosterLearnerColumns },
    },
  });
  return rows.sort((a, b) => compareLearners(a.learner, b.learner));
}

/** The registers of the given classes between two dates with every mark. */
export async function listRegistersBetween(
  db: DbClient,
  tenantId: string,
  classGroupIds: string[],
  range: { from: string; to: string },
) {
  if (classGroupIds.length === 0) return [];
  return db.query.registers.findMany({
    where: {
      tenantId,
      classGroupId: { in: classGroupIds },
      date: { gte: range.from, lte: range.to },
    },
    with: {
      records: {
        columns: {
          learnerId: true,
          status: true,
          reason: true,
          minutesLate: true,
          note: true,
        },
      },
    },
  });
}

/** One register with every mark and the correction history of its marks. */
export async function findRegister(
  db: DbClient,
  tenantId: string,
  classGroupId: string,
  date: string,
  session: RegisterSession,
) {
  const row = await db.query.registers.findFirst({
    where: {
      tenantId,
      classGroupId,
      date,
      session,
    },
    with: {
      records: {
        columns: {
          id: true,
          learnerId: true,
          status: true,
          reason: true,
          minutesLate: true,
          note: true,
        },
        with: {
          corrections: {
            columns: {
              fromStatus: true,
              toStatus: true,
              reason: true,
              correctedBy: true,
              correctedAt: true,
            },
            orderBy: { correctedAt: "desc" },
          },
        },
      },
    },
  });
  return row ?? null;
}

export type RegisterWithRecords = NonNullable<Awaited<ReturnType<typeof findRegister>>>;

export type NewRegister = {
  tenantId: string;
  institutionId: string;
  classGroupId: string;
  academicYearId: string;
  academicPeriodId: string | null;
  date: string;
  session: RegisterSession;
  takenBy: string;
};

/** Creates the register unless another request created it first; returns `null` then. */
export async function insertRegister(db: DbClient, values: NewRegister) {
  const [row] = await db
    .insert(registers)
    .values(values)
    .onConflictDoNothing({
      target: [
        registers.tenantId,
        registers.classGroupId,
        registers.date,
        registers.session,
      ],
    })
    .returning({ id: registers.id, version: registers.version });
  return row ?? null;
}

/**
 * Claims the next version of a register. Returns `null` when the register changed since the
 * client loaded `expectedVersion` (someone else saved first), so the caller can refuse the save.
 */
export async function advanceRegister(
  db: DbClient,
  tenantId: string,
  id: string,
  expectedVersion: number,
  values: { submittedBy?: string; submittedAt?: Date; status?: "submitted" },
) {
  const [row] = await db
    .update(registers)
    .set({ ...values, version: sql`${registers.version} + 1` })
    .where(and(eq(registers.tenantId, tenantId), eq(registers.id, id), eq(registers.version, expectedVersion)))
    .returning({ id: registers.id, version: registers.version });
  return row ?? null;
}

export type MarkValues = {
  learnerId: string;
  status: AttendanceStatus;
  reason: AbsenceReason | null;
  minutesLate: number | null;
  note: string | null;
};

/** Inserts or replaces marks of one register; returns each mark's id by learner. */
export async function upsertMarks(
  db: DbClient,
  tenantId: string,
  registerId: string,
  recordedBy: string,
  marks: MarkValues[],
) {
  if (marks.length === 0) return [];
  return db
    .insert(attendanceRecords)
    .values(marks.map(mark => ({
      ...mark,
      tenantId,
      registerId,
      recordedBy,
    })))
    .onConflictDoUpdate({
      target: [attendanceRecords.tenantId, attendanceRecords.registerId, attendanceRecords.learnerId],
      set: {
        status: sql`excluded.status`,
        reason: sql`excluded.reason`,
        minutesLate: sql`excluded.minutes_late`,
        note: sql`excluded.note`,
        recordedBy: sql`excluded.recorded_by`,
        updatedAt: new Date(),
      },
    })
    .returning({ id: attendanceRecords.id, learnerId: attendanceRecords.learnerId });
}

export type NewCorrection = {
  tenantId: string;
  recordId: string;
  fromStatus: AttendanceStatus;
  toStatus: AttendanceStatus;
  reason: string;
  correctedBy: string;
};

export async function insertCorrections(db: DbClient, values: NewCorrection[]) {
  if (values.length === 0) return;
  await db.insert(attendanceCorrections).values(values);
}

/**
 * Submitted marks per learner and status for a class over a date range. Reporting aggregate, so
 * it uses `select … group by` rather than loading every mark.
 */
export async function countClassMarks(db: DbClient, tenantId: string, classGroupIds: string[], from: string, to: string) {
  if (classGroupIds.length === 0) return [];
  return db
    .select({
      classGroupId: registers.classGroupId,
      learnerId: attendanceRecords.learnerId,
      status: attendanceRecords.status,
      marks: count(),
    })
    .from(attendanceRecords)
    .innerJoin(registers, eq(registers.id, attendanceRecords.registerId))
    .where(
      and(
        eq(attendanceRecords.tenantId, tenantId),
        eq(registers.tenantId, tenantId),
        inArray(registers.classGroupId, classGroupIds),
        eq(registers.status, "submitted"),
        gte(registers.date, from),
        lte(registers.date, to),
      ),
    )
    .groupBy(registers.classGroupId, attendanceRecords.learnerId, attendanceRecords.status);
}

/** Submitted registers of each class. */
export async function countSubmittedRegisters(
  db: DbClient,
  tenantId: string,
  classGroupIds: string[],
  from: string,
  to: string,
): Promise<Map<string, number>> {
  if (classGroupIds.length === 0) return new Map();
  const rows = await db
    .select({
      classGroupId: registers.classGroupId,
      amount: count(),
    })
    .from(registers)
    .where(
      and(
        eq(registers.tenantId, tenantId),
        inArray(registers.classGroupId, classGroupIds),
        eq(registers.status, "submitted"),
        gte(registers.date, from),
        lte(registers.date, to),
      ),
    )
    .groupBy(registers.classGroupId);
  return new Map(rows.map(row => [row.classGroupId, row.amount]));
}

/** Learners who were in a class at any time in the range. */
export async function listClassLearnersInRange(
  db: DbClient,
  tenantId: string,
  classGroupId: string,
  from: string,
  to: string,
) {
  return (await listLearnersInClasses(db, tenantId, [classGroupId], from, to)).map(row => row.learner);
}

/** Learners who were in one of these classes at any time in the range, once each, with their latest class. */
export async function listLearnersInClasses(
  db: DbClient,
  tenantId: string,
  classGroupIds: string[],
  from: string,
  to: string,
) {
  if (classGroupIds.length === 0) return [];
  const rows = await db.query.enrolments.findMany({
    where: {
      tenantId,
      classGroupId: { in: classGroupIds },
      enrolledOn: { lte: to },
      OR: [
        {
          leftOn: { isNull: true },
        },
        {
          leftOn: { gt: from },
        },
      ],
    },
    columns: { learnerId: true, classGroupId: true },
    with: {
      learner: { columns: rosterLearnerColumns },
    },
    orderBy: { enrolledOn: "desc" },
  });

  const seen = new Set<string>();
  return rows
    .filter((row) => {
      if (seen.has(row.learnerId)) return false;
      seen.add(row.learnerId);
      return true;
    })
    .sort(({ learner: a }, { learner: b }) =>
      a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName));
}

/** A learner's submitted marks in a range, newest first, with the register's day and class. */
export async function listMarkStatuses(db: DbClient, tenantId: string, learnerIds: string[], from: string, to: string) {
  if (learnerIds.length === 0) return [];
  return db.query.attendanceRecords.findMany({
    where: {
      tenantId,
      learnerId: { in: learnerIds },
      register: {
        status: "submitted",
        date: { gte: from, lte: to },
      },
    },
    columns: { learnerId: true, status: true },
  });
}

export async function listLearnerMarks(db: DbClient, tenantId: string, learnerId: string, from: string, to: string) {
  const rows = await db.query.attendanceRecords.findMany({
    where: {
      tenantId,
      learnerId,
      register: {
        status: "submitted",
        date: { gte: from, lte: to },
      },
    },
    columns: {
      status: true,
      reason: true,
      minutesLate: true,
      note: true,
    },
    with: {
      register: {
        columns: { date: true, session: true },
        with: {
          classGroup: {
            columns: { name: true },
          },
        },
      },
    },
  });

  const sessionOrder = { afternoon: 0, daily: 1, morning: 2 } as const;
  return rows.sort((a, b) =>
    b.register.date.localeCompare(a.register.date)
    || sessionOrder[a.register.session] - sessionOrder[b.register.session]);
}

/** The latest active enrolment of a learner (for the default report range). */
export async function findLatestEnrolment(db: DbClient, tenantId: string, learnerId: string) {
  const row = await db.query.enrolments.findFirst({
    where: { tenantId, learnerId },
    columns: { academicYearId: true, institutionId: true, status: true },
    orderBy: { enrolledOn: "desc" },
  });
  return row ?? null;
}

/**
 * Marks of submitted registers per day and status for a school (dashboard trend). `classIds`
 * narrows it to a teacher's classes; an empty list returns nothing.
 */
export async function countMarksByDate(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  from: string,
  to: string,
  classIds?: readonly string[],
) {
  if (classIds && classIds.length === 0) return [];
  return db
    .select({
      date: registers.date,
      status: attendanceRecords.status,
      marks: count(),
    })
    .from(attendanceRecords)
    .innerJoin(registers, eq(registers.id, attendanceRecords.registerId))
    .where(
      and(
        eq(attendanceRecords.tenantId, tenantId),
        eq(registers.tenantId, tenantId),
        eq(registers.institutionId, institutionId),
        eq(registers.status, "submitted"),
        gte(registers.date, from),
        lte(registers.date, to),
        classIds
          ? inArray(registers.classGroupId, [...classIds])
          : undefined,
      ),
    )
    .groupBy(registers.date, attendanceRecords.status)
    .orderBy(registers.date);
}
