import type { Announcement, AnnouncementInput } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { AnnouncementRowWithTarget, AnnouncementValues } from "../queries/communication/announcements";
import { findClass } from "../queries/academic/classes";
import { findLevel } from "../queries/academic/levels";
import {
  findAnnouncement,
  insertAnnouncement,
  listCurrentClasses,
  listFamilyAnnouncements,
  updateAnnouncement,
} from "../queries/communication/announcements";
import { academicErrors, announcementErrors } from "./errors";
import { loadFamilyLearners } from "./family";

export function toAnnouncement(row: AnnouncementRowWithTarget): Announcement {
  return {
    id: row.id,
    institution_id: row.institutionId,
    audience: row.audience,
    level_id: row.levelId,
    class_group_id: row.classGroupId,
    target_name: row.classGroup?.name ?? row.level?.name ?? null,
    title: row.title,
    body: row.body,
    pinned: row.pinned,
    expires_on: row.expiresOn,
    emailed_at: row.emailedAt?.toISOString() ?? null,
    created_at: row.createdAt.toISOString(),
  };
}

export async function saveAnnouncement(
  db: DbClient,
  tenantId: string,
  input: AnnouncementInput & { actor_user_id: string },
  id?: string,
): Promise<Announcement> {
  const { institution_id: institutionId } = input;
  if (input.level_id) {
    const level = await findLevel(db, tenantId, input.level_id);
    if (level?.institutionId !== institutionId) throw academicErrors.levelNotFound();
  }
  if (input.class_group_id) {
    const classGroup = await findClass(db, tenantId, input.class_group_id);
    if (classGroup?.institutionId !== institutionId) throw academicErrors.classNotFound();
  }
  const values: AnnouncementValues = {
    audience: input.audience,
    levelId: input.level_id,
    classGroupId: input.class_group_id,
    title: input.title,
    body: input.body,
    pinned: input.pinned,
    expiresOn: input.expires_on,
  };
  if (id && !await updateAnnouncement(db, tenantId, institutionId, id, values)) throw announcementErrors.notFound();
  const savedId = id ?? await insertAnnouncement(db, {
    ...(input.id && { id: input.id }),
    ...values,
    tenantId,
    institutionId,
    createdByUserId: input.actor_user_id,
  });
  return toAnnouncement((await findAnnouncement(db, tenantId, savedId))!);
}

/** An announcement the device had already sent. Somebody may have deleted it since. */
export async function loadAnnouncement(db: DbClient, tenantId: string, id: string): Promise<Announcement> {
  const row = await findAnnouncement(db, tenantId, id);
  if (!row) throw announcementErrors.notFound();
  return toAnnouncement(row);
}

export async function loadFamilyAnnouncements(
  db: DbClient,
  tenantId: string,
  userId: string,
  today: string,
): Promise<Announcement[]> {
  const learners = await loadFamilyLearners(db, tenantId, userId);
  const classes = await listCurrentClasses(db, tenantId, learners.map(learner => learner.id));
  const rows = await listFamilyAnnouncements(db, tenantId, {
    institutionIds: [
      ...new Set(learners.map(learner => learner.institution_id)),
    ],
    levelIds: [
      ...new Set(classes.flatMap(row => row.classGroup.levelId ?? [])),
    ],
    classGroupIds: [
      ...new Set(classes.map(row => row.classGroupId)),
    ],
  }, today);
  return rows.map(toAnnouncement);
}
