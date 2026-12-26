import type {
  ImportLearnersValues,
  LearnerImportChange,
  LearnerImportCheckRow,
  LearnerImportIssue,
} from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { LearnerForUpdate } from "../queries/student/learners";
import type { LearnerUpdatePlan } from "./learnerUpdateRules";
import { blocksImport } from "@athena/contracts";
import { closeEnrolment, countActiveInClasses, insertEnrolments, listClassesWithYear, lockClasses } from "../queries/student/enrolments";
import {
  changeGuardian,
  changeRelationship,
  insertGuardians,
  insertLinks,
  listGuardiansByPhones,
} from "../queries/student/guardians";
import { listHouses } from "../queries/student/houses";
import {
  insertLearners,
  listLearnersBySurname,
  listLearnersForUpdate,
  reserveAdmissionSequences,
  takenAdmissionNumbers,
  updateLearner,
} from "../queries/student/learners";
import { ADMISSION_NUMBER_ATTEMPTS, admissionYear, formatAdmissionNumber } from "./admissionNumbers";
import { today } from "./enrolmentRules";
import { studentErrors } from "./errors";
import { learnerValues } from "./learners";
import { changesClass, isSamePerson, planLearnerUpdate, sameText } from "./learnerUpdateRules";

type ImportGuardian = NonNullable<ImportLearnersValues["rows"][number]["learner"]["guardians"][number]["guardian"]>;

type ImportClass = {
  id: string;
  academicYearId: string;
  levelId: string | null;
  programmeId: string | null;
  capacity: number | null;
  enrolled: number;
  yearStartsOn: string;
};

function personKey(firstName: string, lastName: string, extra: string | null): string {
  return JSON.stringify([
    sameText(firstName),
    sameText(lastName),
    extra,
  ]);
}

/**
 * The classes of a list that can take learners. Locks them in one fixed order, so two imports
 * into the same classes wait for each other instead of blocking each other.
 */
async function loadClasses(db: DbClient, tenantId: string, institutionId: string, given: string[], lock: boolean) {
  const ids = [
    ...new Set(given),
  ];
  // Only saving needs the places to stay free; a preview must not make anyone wait.
  if (lock) await lockClasses(db, tenantId, ids);
  const rows = await listClassesWithYear(db, tenantId, institutionId, ids);
  const learners = await countActiveInClasses(db, tenantId, ids);
  return new Map(rows.flatMap(({ academicYear, ...row }): [string, ImportClass][] => academicYear && academicYear.status !== "closed"
    ? [
        [
          row.id,
          { ...row, enrolled: learners.get(row.id) ?? 0, yearStartsOn: academicYear.startsOn },
        ],
      ]
    : []));
}

/**
 * Everything that keeps rows from being saved as they are, and which rows are about learners who are
 * already here (`existing`, by row). Changes nothing; `lock` keeps the places in the classes until the end.
 */
export async function findImportIssues(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  rows: LearnerImportCheckRow[],
  lock = false,
): Promise<{ issues: LearnerImportIssue[]; classes: Map<string, ImportClass>; existing: Map<number, LearnerForUpdate> }> {
  const numbers = rows.flatMap(row => row.admission_number ?? []);
  const holders = new Map((await listLearnersForUpdate(db, tenantId, institutionId, [
    ...new Set(numbers),
  ])).map(learner => [learner.admissionNumber, learner]));
  const known = await listLearnersBySurname(db, tenantId, institutionId, [
    ...new Set(rows.map(row => row.last_name.toLowerCase())),
  ]);
  const houses = rows.some(row => row.house_id)
    ? new Set((await listHouses(db, tenantId, institutionId)).map(house => house.id))
    : new Set<string>();
  const classes = await loadClasses(db, tenantId, institutionId, rows.flatMap(row => row.class_group_id ?? []), lock);

  const people = new Set(known.map(learner => personKey(learner.firstName, learner.lastName, learner.dateOfBirth)));
  const usedNumbers = new Set<string>();
  const places = new Map([...classes].map(([id, item]) => [id, item.enrolled]));
  const existing = new Map<number, LearnerForUpdate>();

  const issues = rows.flatMap((row) => {
    const problems: LearnerImportIssue["problem"][] = [];
    const holder = holders.get(row.admission_number ?? "");
    const same = holder && isSamePerson({
      firstName: row.first_name,
      lastName: row.last_name,
      dateOfBirth: row.date_of_birth,
    }, holder)
      ? holder
      : null;

    if (row.admission_number) {
      if (usedNumbers.has(row.admission_number)) problems.push("admission_number_repeated");
      else if (same) problems.push("already_added");
      else if (holder) problems.push("admission_number_taken");
      usedNumbers.add(row.admission_number);
    }

    const person = personKey(row.first_name, row.last_name, row.date_of_birth);
    if (!same && people.has(person)) problems.push("possible_duplicate");
    people.add(person);
    if (same) existing.set(row.row, same);

    if (row.house_id && !houses.has(row.house_id)) problems.push("house_unavailable");

    if (row.class_group_id && !(same && staysInClass(same, row.class_group_id, classes))) {
      const target = classes.get(row.class_group_id);
      if (!target) {
        problems.push("class_unavailable");
      }
      else {
        const next = places.get(target.id)! + 1;
        places.set(target.id, next);
        if (target.capacity !== null && next > target.capacity) problems.push("class_full");
      }
    }
    return problems.map(problem => ({ row: row.row, problem }));
  });
  return { issues, classes, existing };
}

/** A known learner who is in the class already, or who left the school, needs no place in it. */
function staysInClass(learner: LearnerForUpdate, classGroupId: string, classes: Map<string, ImportClass>): boolean {
  const year = classes.get(classGroupId)?.academicYearId;
  return year
    ? !changesClass(learner, classGroupId, year)
    : learner.enrolments.some(item => item.status === "active" && item.classGroupId === classGroupId);
}

function checkRows(rows: ImportLearnersValues["rows"]): LearnerImportCheckRow[] {
  return rows.map(({ row, learner }) => ({
    row,
    first_name: learner.first_name,
    last_name: learner.last_name,
    date_of_birth: learner.date_of_birth,
    admission_number: learner.admission_number,
    class_group_id: learner.enrolment?.class_group_id ?? null,
    house_id: learner.house_id,
  }));
}

type PlannedUpdate = { row: ImportLearnersValues["rows"][number]; learner: LearnerForUpdate; plan: LearnerUpdatePlan };

function planUpdates(
  rows: ImportLearnersValues["rows"],
  existing: Map<number, LearnerForUpdate>,
  classes: Map<string, ImportClass>,
): PlannedUpdate[] {
  return rows.flatMap((row) => {
    const learner = existing.get(row.row);
    if (!learner) return [];
    const yearId = classes.get(row.learner.enrolment?.class_group_id ?? "")?.academicYearId ?? null;
    return [
      {
        row,
        learner,
        plan: planLearnerUpdate(row, learner, yearId),
      },
    ];
  });
}

/** What rows about known learners would change. Saves nothing. */
export async function compareLearners(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  rows: ImportLearnersValues["rows"],
): Promise<{ row: number; changes: LearnerImportChange[] }[]> {
  const { existing, classes } = await findImportIssues(db, tenantId, institutionId, checkRows(rows));
  return planUpdates(rows, existing, classes).map(({ row, plan }) => ({ row: row.row, changes: plan.changes }));
}

/** The first day in a class: its year may have begun after the learner joined the school. */
function firstDay(admissionDate: string, target: ImportClass): string {
  return admissionDate > target.yearStartsOn
    ? admissionDate
    : target.yearStartsOn;
}

async function moveToClass(db: DbClient, tenantId: string, institutionId: string, learner: LearnerForUpdate, target: ImportClass) {
  const inYear = learner.enrolments.filter(item => item.academicYearId === target.academicYearId);
  const current = inYear.find(item => item.status === "active");
  // Whoever was in a class of this year before changes today; the time in the other class stays.
  const latest = [
    today(),
    target.yearStartsOn,
    ...inYear.map(item => item.enrolledOn),
  ].sort().at(-1)!;
  const from = inYear.length > 0
    ? latest
    : firstDay(learner.admissionDate, target);

  if (current) {
    const closed = await closeEnrolment(db, tenantId, current.id, { status: "moved", leftOn: from, reason: null });
    if (!closed) throw studentErrors.enrolmentClosed();
  }
  await insertEnrolments(db, [
    {
      tenantId,
      institutionId,
      learnerId: learner.id,
      academicYearId: target.academicYearId,
      classGroupId: target.id,
      educationLevelId: target.levelId,
      programmeId: target.programmeId ?? current?.programmeId ?? null,
      enrolledOn: from,
    },
  ]);
}

/** A free admission number for every row without one, taken from the counter in blocks. */
async function numberRows(
  db: DbClient,
  tenantId: string,
  institution: { id: string; code: string },
  rows: ImportLearnersValues["rows"],
): Promise<Map<number, string>> {
  const numbers = new Map(rows.flatMap(({ row, learner }) => learner.admission_number
    ? [
        [row, learner.admission_number] as const,
      ]
    : []));
  const typed = new Set(numbers.values());
  const byYear = Map.groupBy(
    rows.filter(({ learner }) => !learner.admission_number),
    ({ learner }) => admissionYear(learner.admission_date),
  );

  for (const [year, unnumbered] of byYear) {
    let waiting = unnumbered.map(({ row }) => row);
    for (let attempt = 0; waiting.length > 0; attempt++) {
      if (attempt === ADMISSION_NUMBER_ATTEMPTS) throw studentErrors.admissionNumberUnavailable();
      const amount = waiting.length;
      const last = await reserveAdmissionSequences(db, tenantId, institution.id, year, amount);
      const candidates = waiting.map((_, index) => formatAdmissionNumber(institution.code, year, last - amount + 1 + index));
      const taken = await takenAdmissionNumbers(db, tenantId, institution.id, candidates);
      const free = candidates.filter(candidate => !taken.has(candidate) && !typed.has(candidate));
      free.forEach((candidate, index) => numbers.set(waiting[index]!, candidate));
      waiting = waiting.slice(free.length);
    }
  }
  return numbers;
}

type NewLink = { learnerId: string; link: ImportLearnersValues["rows"][number]["learner"]["guardians"][number]; isPrimary: boolean };

/**
 * Links guardians to learners, creating the ones the school does not know. Brothers and sisters share
 * a guardian when both the phone number and the name are the same.
 */
async function linkGuardians(db: DbClient, tenantId: string, links: NewLink[]) {
  // The first row that names someone decides how their name is written.
  const details = new Map<string, ImportGuardian>();
  for (const { link } of links) {
    const key = personKey(link.guardian!.first_name, link.guardian!.last_name, link.guardian!.phone);
    if (!details.has(key)) details.set(key, link.guardian!);
  }
  const guardianIds = new Map<string, string>();
  const remember = (people: { id: string; firstName: string; lastName: string; phone: string }[]) => {
    for (const person of people) {
      const key = personKey(person.firstName, person.lastName, person.phone);
      if (!guardianIds.has(key)) guardianIds.set(key, person.id);
    }
  };
  remember(await listGuardiansByPhones(db, tenantId, [
    ...new Set([
      ...details.values(),
    ].map(item => item.phone)),
  ]));
  remember(await insertGuardians(db, tenantId, [...details].filter(([key]) => !guardianIds.has(key)).map(([, item]) => item)));

  // The same person written twice in one row is one guardian.
  const unique = new Map(links.map((item) => {
    const guardian = item.link.guardian!;
    const guardianId = guardianIds.get(personKey(guardian.first_name, guardian.last_name, guardian.phone))!;
    return [
      `${item.learnerId}:${guardianId}`,
      { ...item, guardianId },
    ];
  }));
  await insertLinks(db, [
    ...unique.values(),
  ].map(({ learnerId, guardianId, link, isPrimary }) => ({
    tenantId,
    learnerId,
    guardianId,
    relationship: link.relationship,
    isPrimary,
    isEmergencyContact: link.is_emergency_contact,
    isFeePayer: link.is_fee_payer,
    canPickUp: link.can_pick_up,
    livesWith: link.lives_with,
  })));
}

async function saveUpdate(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  { row, learner, plan }: PlannedUpdate,
  classes: Map<string, ImportClass>,
) {
  if (Object.keys(plan.values).length > 0) await updateLearner(db, tenantId, learner.id, plan.values);

  const added: NewLink[] = [];
  for (const { guardianId, details, relationship, index } of plan.guardians) {
    if (!guardianId) {
      const link = row.learner.guardians[index]!;
      added.push({
        learnerId: learner.id,
        link,
        isPrimary: link.is_primary && !learner.guardianLinks.some(item => item.isPrimary),
      });
      continue;
    }
    if (Object.keys(details).length > 0) await changeGuardian(db, tenantId, guardianId, details);
    if (relationship) await changeRelationship(db, tenantId, learner.id, guardianId, relationship);
  }
  if (added.length > 0) await linkGuardians(db, tenantId, added);

  if (plan.classGroupId) await moveToClass(db, tenantId, institutionId, learner, classes.get(plan.classGroupId)!);
}

/**
 * Saves a batch of learners with their guardians and classes: all of them or none. Learners who are
 * already here get the details that changed; empty cells leave theirs alone, and their admission
 * number never changes. Sending the same rows again changes nothing.
 */
export async function importLearners(
  db: DbClient,
  input: ImportLearnersValues,
): Promise<{ created: number; updated: number[]; unchanged: number[] }> {
  const { tenant_id: tenantId, institution_id: institutionId } = input;

  const { issues, classes, existing } = await findImportIssues(db, tenantId, institutionId, checkRows(input.rows), true);
  if (issues.some(issue => blocksImport(issue.problem, input))) throw studentErrors.importRowsBlocked();

  const planned = planUpdates(input.rows, existing, classes);
  const changed = planned.filter(({ plan }) => plan.changes.length > 0);
  for (const update of changed) await saveUpdate(db, tenantId, institutionId, update, classes);
  const outcome = {
    updated: changed.map(({ row }) => row.row),
    unchanged: planned.filter(({ plan }) => plan.changes.length === 0).map(({ row }) => row.row),
  };

  const rows = input.rows.filter(({ row }) => !existing.has(row));
  if (rows.length === 0) return { created: 0, ...outcome };

  const numbers = await numberRows(db, tenantId, { id: institutionId, code: input.institution_code }, rows);
  const created = await insertLearners(db, rows.map(({ row, learner }) => ({
    tenantId,
    institutionId,
    ...learnerValues(learner, numbers.get(row)!),
  })));
  const learnerIds = new Map(created.map(learner => [learner.admissionNumber, learner.id]));
  const learnerIdOf = (row: number) => learnerIds.get(numbers.get(row)!)!;

  await linkGuardians(db, tenantId, rows.flatMap(({ row, learner }) =>
    learner.guardians.map(link => ({
      learnerId: learnerIdOf(row),
      link,
      isPrimary: link.is_primary,
    }))));

  await insertEnrolments(db, rows.flatMap(({ row, learner }) => {
    const target = classes.get(learner.enrolment?.class_group_id ?? "");
    if (!target) return [];
    return [
      {
        tenantId,
        institutionId,
        learnerId: learnerIdOf(row),
        academicYearId: target.academicYearId,
        classGroupId: target.id,
        educationLevelId: target.levelId,
        programmeId: target.programmeId,
        enrolledOn: firstDay(learner.admission_date, target),
      },
    ];
  }));
  return { created: created.length, ...outcome };
}
