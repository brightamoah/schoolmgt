import type {
  Application,
  ApplicationStatus,
  ApplicationSummary,
  DecideApplicationValues,
  EnrolApplicationValues,
  Intake,
  SaveIntakeRequest,
  SubmitApplicationValues,
  TrackedApplication,
} from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { ApplicationRow } from "../queries/admissions/applications";
import type { IntakeRow } from "../queries/admissions/intakes";
import { acceptsApplications, applicationMoves, seatHoldingStatuses } from "@athena/contracts";
import { createOpaqueToken, hashOpaqueToken } from "@athena/platform";
import { listLevels } from "../queries/academic/levels";
import { findYearHeader } from "../queries/academic/years";
import {
  findApplication,
  findApplicationIdByToken,
  insertApplication,
  insertEvent,
  insertToken,
  lockApplication,
  updateApplication,
} from "../queries/admissions/applications";
import {
  countByIntakeLevel,
  countSeatsTaken,
  deleteIntake,
  findIntake,
  insertIntake,
  listIntakes,
  lockIntakeLevel,
  replaceIntakeLevels,
  updateIntake,
} from "../queries/admissions/intakes";
import { insertLearner } from "../queries/student/learners";
import { takeNumbers } from "./billingNumbers";
import { placeLearners } from "./enrolment";
import { academicErrors, admissionsErrors } from "./errors";
import { learnerValues, linkGuardian, resolveAdmissionNumber } from "./learners";

const TOKEN_LIFETIME_DAYS = 400;

// ── Intakes ─────────────────────────────────────────────────────────────────────────────────────

type LevelCount = Awaited<ReturnType<typeof countByIntakeLevel>>[number];

export function toIntake(row: IntakeRow, counts: LevelCount[]): Intake {
  const own = counts.filter(item => item.intakeId === row.id);
  const holdsSeat = (status: ApplicationStatus) => (seatHoldingStatuses as readonly ApplicationStatus[]).includes(status);
  return {
    id: row.id,
    institution_id: row.institutionId,
    academic_year_id: row.academicYearId,
    year_name: row.academicYear.name,
    name: row.name,
    status: row.status,
    opens_on: row.opensOn,
    closes_on: row.closesOn,
    instructions: row.instructions,
    levels: [...row.levels].sort((a, b) => a.level.sequence - b.level.sequence).map(item => ({
      level_id: item.levelId,
      level_name: item.level.name,
      seats: item.seats,
      taken: own
        .filter(entry => entry.levelId === item.levelId && holdsSeat(entry.status))
        .reduce((sum, entry) => sum + entry.count, 0),
    })),
    application_count: own.reduce((sum, entry) => sum + entry.count, 0),
  };
}

export async function loadIntakes(db: DbClient, tenantId: string, institutionId: string): Promise<Intake[]> {
  const rows = await listIntakes(db, tenantId, institutionId);
  const counts = await countByIntakeLevel(db, tenantId, rows.map(row => row.id));
  return rows.map(row => toIntake(row, counts));
}

export async function saveIntake(
  db: DbClient,
  tenantId: string,
  id: string | null,
  input: SaveIntakeRequest,
): Promise<Intake> {
  const year = await findYearHeader(db, tenantId, input.academic_year_id);
  if (!year || year.institutionId !== input.institution_id) throw academicErrors.yearNotFound();
  if (year.status === "closed" && input.status !== "closed") throw academicErrors.yearClosed();
  const known = new Set((await listLevels(db, tenantId, input.institution_id)).map(level => level.id));
  if (input.levels.some(item => !known.has(item.level_id))) throw academicErrors.levelNotFound();

  if (id) {
    const current = await findIntake(db, tenantId, id);
    if (!current || current.institutionId !== input.institution_id) throw admissionsErrors.intakeNotFound();
    const used = await countByIntakeLevel(db, tenantId, [id]);
    // Applications keep pointing at their level and year.
    if (used.some(item => !input.levels.some(level => level.level_id === item.levelId))) {
      throw admissionsErrors.levelHasApplications();
    }
    if (used.length > 0 && current.academicYearId !== input.academic_year_id) throw admissionsErrors.intakeInUse();
    await updateIntake(db, tenantId, id, input);
  }
  const savedId = id ?? await insertIntake(db, tenantId, input);
  await replaceIntakeLevels(db, tenantId, savedId, input.levels);
  return toIntake((await findIntake(db, tenantId, savedId))!, await countByIntakeLevel(db, tenantId, [savedId]));
}

export async function removeIntake(db: DbClient, tenantId: string, id: string, institutionId: string) {
  const current = await findIntake(db, tenantId, id);
  if (!current || current.institutionId !== institutionId) throw admissionsErrors.intakeNotFound();
  if ((await countByIntakeLevel(db, tenantId, [id])).length > 0) throw admissionsErrors.intakeInUse();
  await deleteIntake(db, tenantId, id);
}

// ── Applications ────────────────────────────────────────────────────────────────────────────────

type SummaryRow = Omit<ApplicationRow, "events">;

function fullName(row: { firstName: string; middleName: string | null; lastName: string }) {
  return [row.firstName, row.middleName, row.lastName].filter(Boolean).join(" ");
}

export function toApplicationSummary(row: SummaryRow): ApplicationSummary {
  return {
    id: row.id,
    institution_id: row.institutionId,
    reference: row.reference,
    status: row.status,
    first_name: row.firstName,
    middle_name: row.middleName,
    last_name: row.lastName,
    date_of_birth: row.dateOfBirth,
    intake_name: row.intake.name,
    academic_year_id: row.intake.academicYearId,
    level_id: row.levelId,
    level_name: row.level.name,
    guardian_name: `${row.guardianFirstName} ${row.guardianLastName}`,
    guardian_phone: row.guardianPhone,
    submitted_at: row.createdAt.toISOString(),
  };
}

function toApplication(row: ApplicationRow): Application {
  return {
    ...toApplicationSummary(row),
    source: row.source,
    sex: row.sex,
    nationality: row.nationality,
    residency: row.residency,
    previous_school: row.previousSchool,
    relationship: row.guardianRelationship,
    guardian_email: row.guardianEmail,
    guardian_occupation: row.guardianOccupation,
    guardian_address: row.guardianAddress,
    message: row.message,
    offer_expires_on: row.offerExpiresOn,
    decision_note: row.decisionNote,
    learner_id: row.learnerId,
    events: row.events.map(event => ({
      id: event.id,
      from_status: event.fromStatus,
      to_status: event.toStatus,
      by_family: event.actorUserId === null,
      note: event.note,
      created_at: event.createdAt.toISOString(),
    })),
  };
}

async function issueToken(db: DbClient, tenantId: string, applicationId: string): Promise<string> {
  const token = createOpaqueToken();
  await insertToken(db, {
    tenantId,
    applicationId,
    tokenHash: await hashOpaqueToken(token),
    expiresAt: new Date(Date.now() + TOKEN_LIFETIME_DAYS * 86_400_000),
  });
  return token;
}

/** Families can apply only while the intake accepts applications; staff can add paper forms any time. */
export async function submitApplication(db: DbClient, input: SubmitApplicationValues) {
  const tenantId = input.tenant_id;
  const intake = await findIntake(db, tenantId, input.intake_id);
  if (!intake || intake.institutionId !== input.institution_id) throw admissionsErrors.intakeNotFound();
  const open = acceptsApplications(
    { status: intake.status, opens_on: intake.opensOn, closes_on: intake.closesOn },
    input.today,
  );
  if (!open && !input.actor_user_id) throw admissionsErrors.intakeClosed();
  if (!intake.levels.some(item => item.levelId === input.level_id)) throw academicErrors.levelNotFound();
  if (input.date_of_birth >= input.today) throw admissionsErrors.birthDate();

  const [reference] = await takeNumbers(
    db,
    "application",
    {
      tenant_id: tenantId,
      institution_id: input.institution_id,
      institution_code: input.institution_code,
      today: input.today,
    },
    1,
  );
  const id = await insertApplication(db, {
    tenantId,
    institutionId: input.institution_id,
    intakeId: intake.id,
    levelId: input.level_id,
    reference: reference!,
    source: input.actor_user_id
      ? "staff"
      : "online",
    firstName: input.first_name,
    middleName: input.middle_name,
    lastName: input.last_name,
    dateOfBirth: input.date_of_birth,
    sex: input.sex,
    nationality: input.nationality,
    residency: input.residency,
    previousSchool: input.previous_school,
    guardianFirstName: input.guardian.first_name,
    guardianLastName: input.guardian.last_name,
    guardianRelationship: input.relationship,
    guardianPhone: input.guardian.phone,
    guardianEmail: input.guardian.email,
    guardianOccupation: input.guardian.occupation,
    guardianAddress: input.guardian.address,
    message: input.message,
  });
  await insertEvent(db, {
    tenantId,
    applicationId: id,
    toStatus: "submitted",
    actorUserId: input.actor_user_id,
  });
  return { reference, token: await issueToken(db, tenantId, id) };
}

export async function loadApplication(db: DbClient, tenantId: string, id: string, institutionId: string) {
  const row = await findApplication(db, tenantId, id);
  if (!row || row.institutionId !== institutionId) throw admissionsErrors.applicationNotFound();
  return toApplication(row);
}

async function lockedApplication(db: DbClient, tenantId: string, id: string, institutionId?: string) {
  await lockApplication(db, tenantId, id);
  const row = await findApplication(db, tenantId, id);
  if (!row || (institutionId && row.institutionId !== institutionId)) throw admissionsErrors.applicationNotFound();
  return row;
}

async function assertSeat(db: DbClient, tenantId: string, row: ApplicationRow) {
  const level = await lockIntakeLevel(db, tenantId, row.intakeId, row.levelId);
  if (!level || level.seats === null) return;
  if (await countSeatsTaken(db, tenantId, row.intakeId, row.levelId) >= level.seats) throw admissionsErrors.levelFull();
}

export async function decideApplication(db: DbClient, id: string, input: DecideApplicationValues) {
  const tenantId = input.tenant_id;
  const row = await lockedApplication(db, tenantId, id, input.institution_id);
  if (!applicationMoves(row.status, "staff").includes(input.status)) throw admissionsErrors.statusChange();
  const offering = input.status === "offered";
  if (offering) {
    if (input.offer_expires_on && input.offer_expires_on < input.today) throw admissionsErrors.offerDate();
    if (!input.override_seats) await assertSeat(db, tenantId, row);
  }
  await updateApplication(db, tenantId, id, {
    status: input.status,
    decisionNote: input.message,
    // Accepting keeps the date on record; anything else starts over.
    ...(input.status === "accepted"
      ? {}
      : {
          offerExpiresOn: offering
            ? input.offer_expires_on
            : null,
        }),
  });
  await insertEvent(db, {
    tenantId,
    applicationId: id,
    fromStatus: row.status,
    toStatus: input.status,
    actorUserId: input.actor_user_id,
    note: input.note,
  });
  return {
    application: await loadApplication(db, tenantId, id, input.institution_id),
    token: await issueToken(db, tenantId, id),
  };
}

/** Today's date at each school, keyed by institution id. */
type SchoolDates = Record<string, string>;

function toTracked(row: ApplicationRow, dates: SchoolDates): TrackedApplication {
  const today = dates[row.institutionId];
  if (!today) throw admissionsErrors.applicationNotFound();
  const expired = row.status === "offered" && row.offerExpiresOn !== null && row.offerExpiresOn < today;
  return {
    reference: row.reference,
    institution_id: row.institutionId,
    learner_name: fullName(row),
    intake_name: row.intake.name,
    level_name: row.level.name,
    status: row.status,
    offer_expires_on: row.offerExpiresOn,
    offer_expired: expired,
    decision_note: row.decisionNote,
    submitted_at: row.createdAt.toISOString(),
    moves: applicationMoves(row.status, "family").filter(status => !(expired && status === "accepted")),
    events: row.events.map(event => ({
      id: event.id,
      to_status: event.toStatus,
      by_family: event.actorUserId === null,
      created_at: event.createdAt.toISOString(),
    })),
  };
}

async function applicationIdFor(db: DbClient, tenantId: string, token: string) {
  const id = await findApplicationIdByToken(db, tenantId, await hashOpaqueToken(token));
  if (!id) throw admissionsErrors.applicationNotFound();
  return id;
}

/** What the holder of a private link may see. */
export async function trackApplication(db: DbClient, tenantId: string, token: string, dates: SchoolDates) {
  const row = await findApplication(db, tenantId, await applicationIdFor(db, tenantId, token));
  return toTracked(row!, dates);
}

/** The family accepts or declines an offer, or withdraws. */
export async function respondToApplication(
  db: DbClient,
  tenantId: string,
  input: { token: string; status: "accepted" | "declined" | "withdrawn" },
  dates: SchoolDates,
) {
  const id = await applicationIdFor(db, tenantId, input.token);
  const row = await lockedApplication(db, tenantId, id);
  if (!applicationMoves(row.status, "family").includes(input.status)) throw admissionsErrors.statusChange();
  if (!toTracked(row, dates).moves.includes(input.status)) throw admissionsErrors.offerExpired();
  await updateApplication(db, tenantId, id, { status: input.status });
  await insertEvent(db, {
    tenantId,
    applicationId: id,
    fromStatus: row.status,
    toStatus: input.status,
    actorUserId: null,
  });
  return toTracked((await findApplication(db, tenantId, id))!, dates);
}

/** Turns an accepted application into a learner with a guardian and, when chosen, a class. */
export async function enrolApplication(db: DbClient, id: string, input: EnrolApplicationValues): Promise<Application> {
  const tenantId = input.tenant_id;
  const row = await lockedApplication(db, tenantId, id, input.institution_id);
  if (row.status !== "accepted") throw admissionsErrors.statusChange();
  if (row.dateOfBirth >= input.admission_date) throw admissionsErrors.birthDate();

  const admissionNumber = await resolveAdmissionNumber(
    db,
    tenantId,
    { id: row.institutionId, code: input.institution_code },
    null,
    input.admission_date,
  );
  const learner = await insertLearner(db, {
    tenantId,
    institutionId: row.institutionId,
    ...learnerValues({
      first_name: row.firstName,
      middle_name: row.middleName,
      last_name: row.lastName,
      preferred_name: null,
      date_of_birth: row.dateOfBirth,
      sex: row.sex,
      admission_date: input.admission_date,
      nationality: row.nationality,
      national_id: null,
      religion: null,
      home_language: null,
      residency: input.residency,
      house_id: null,
      previous_school: row.previousSchool,
      exam_index_number: null,
      medical_notes: null,
      special_needs: null,
    }, admissionNumber),
  });
  await linkGuardian(db, tenantId, learner.id, {
    guardian_id: input.guardian_id,
    guardian: input.guardian_id
      ? null
      : {
          title: null,
          first_name: row.guardianFirstName,
          last_name: row.guardianLastName,
          phone: row.guardianPhone,
          alt_phone: null,
          email: row.guardianEmail,
          occupation: row.guardianOccupation,
          address: row.guardianAddress,
          preferred_language: null,
        },
    relationship: row.guardianRelationship,
    is_primary: true,
    is_emergency_contact: true,
    is_fee_payer: true,
    can_pick_up: true,
    lives_with: false,
  });
  if (input.class_group_id) {
    await placeLearners(db, tenantId, {
      institutionId: row.institutionId,
      classGroupId: input.class_group_id,
      learnerIds: [learner.id],
      enrolledOn: input.admission_date,
      overrideCapacity: input.override_capacity,
    });
  }
  await updateApplication(db, tenantId, id, { status: "enrolled", learnerId: learner.id });
  await insertEvent(db, {
    tenantId,
    applicationId: id,
    fromStatus: "accepted",
    toStatus: "enrolled",
    actorUserId: input.actor_user_id,
  });
  return loadApplication(db, tenantId, id, input.institution_id);
}
