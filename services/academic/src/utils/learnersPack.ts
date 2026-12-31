import type { LearnersPackPage } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { LEARNERS_PER_ANSWER } from "@athena/contracts";
import { listHealthNotes, listLearnersForDevice, listOpenClasses } from "../queries/student/offline";
import { toLearner } from "./studentMappers";

/**
 * What a device keeps to look learners up without internet. Everybody only for people who manage learners:
 * a teacher's lost device should not hold the whole school.
 */
export async function loadLearnersPage(
  db: DbClient,
  input: { tenant_id: string; institution_id: string; actor_user_id: string; every_learner: boolean; health: boolean; after?: string | undefined },
): Promise<LearnersPackPage> {
  const { tenant_id: tenantId, institution_id: institutionId, every_learner: everyLearner, after } = input;
  const page: LearnersPackPage = {
    institution_id: institutionId,
    every_learner: everyLearner,
    next: null,
    classes: [],
    learners: [],
  };
  const classes = everyLearner && after
    ? []
    : await listOpenClasses(db, tenantId, institutionId, everyLearner
        ? undefined
        : input.actor_user_id);
  if (!everyLearner && classes.length === 0) return page;

  const rows = await listLearnersForDevice(
    db,
    tenantId,
    institutionId,
    everyLearner
      ? null
      : classes.map(item => item.id),
    { after, limit: LEARNERS_PER_ANSWER + 1 },
  );
  const learners = rows.slice(0, LEARNERS_PER_ANSWER);
  if (rows.length > learners.length) page.next = learners.at(-1)!.id;
  if (!after) {
    page.classes = classes.map(item => ({
      id: item.id,
      academic_year_id: item.academicYearId,
      capacity: item.capacity,
      year_closed: false,
    }));
  }
  const notes = input.health
    ? new Map((await listHealthNotes(db, tenantId, learners.map(learner => learner.id))).map(({ id, ...note }) => [id, note]))
    : null;
  page.learners = learners.map(row => toLearner({
    ...row,
    medicalNotes: null,
    specialNeeds: null,
    ...notes?.get(row.id),
  }, notes !== null));
  return page;
}
