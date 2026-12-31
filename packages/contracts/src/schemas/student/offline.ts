import type { ClassRoster, Learner, LearnerListItem, LearnerListResponse } from "./learners";
import { z } from "zod";
import { apiEnvelopeSchema, compiled, institutionScopeSchema, uuidV7Schema } from "../common";
import { learnerListRequestQuerySchema, learnerSchema } from "./learners";

/** Learners in one answer. Small, so a Worker finishes each one well within its time. */
export const LEARNERS_PER_ANSWER = 100;

/** The last learner of the page before. An ID instead of a page number, so nobody is skipped when the list changes. */
const afterField = uuidV7Schema.optional();

export const learnersOfflineQuerySchema = z.object({
  institution_id: uuidV7Schema,
  after: afterField,
  /** Names the device, which may keep health notes when an administrator approved it. */
  device_id: uuidV7Schema.optional(),
});

export const learnersOfflineWithTenantQuerySchema = z.object({
  ...institutionScopeSchema.shape,
  after: afterField,
  actor_user_id: uuidV7Schema,
  /** Set by the portal from the caller's permissions: every learner, or only those of the caller's classes. */
  every_learner: z.stringbool().default(false),
  /** Set by the portal: the caller manages learners and the device was approved. */
  health: z.stringbool().default(false),
});

/** With health notes only on a device an administrator approved. */
export const offlineLearnerDetailSchema = learnerSchema;

const packClassSchema = z.object({
  id: uuidV7Schema,
  academic_year_id: uuidV7Schema,
  capacity: z.number().int().nullable(),
  year_closed: z.boolean(),
});

export const learnersPackPageSchema = z.object({
  institution_id: uuidV7Schema,
  /** False: only learners of the classes the person teaches. */
  every_learner: z.boolean(),
  /** Where the next page starts; null on the last one. */
  next: uuidV7Schema.nullable(),
  /** Classes whose list is complete here. Only on the first page. */
  classes: z.array(packClassSchema),
  learners: z.array(offlineLearnerDetailSchema),
});
export type LearnersPackPage = z.infer<typeof learnersPackPageSchema>;
/** Only for a device an administrator approved. */
export const learnersPackWithHealthResponseSchema = compiled(apiEnvelopeSchema(learnersPackPageSchema));
/** For every other device: health notes are left out, whatever the service says. */
export const learnersPackPageResponseSchema = compiled(apiEnvelopeSchema(learnersPackPageSchema.extend({
  learners: z.array(offlineLearnerDetailSchema.omit({ health: true })),
})));

/** The pages put together: the current learners a person may see without internet. */
export type LearnersPack = LearnersPackPage;

export function toLearnerListItem(learner: Omit<Learner, "health">): LearnerListItem {
  const link = learner.guardians.find(item => item.is_primary);
  return {
    id: learner.id,
    institution_id: learner.institution_id,
    admission_number: learner.admission_number,
    first_name: learner.first_name,
    middle_name: learner.middle_name,
    last_name: learner.last_name,
    preferred_name: learner.preferred_name,
    date_of_birth: learner.date_of_birth,
    sex: learner.sex,
    status: learner.status,
    residency: learner.residency,
    house_id: learner.house_id,
    photo_version: learner.photo_version,
    current_enrolment: learner.current_enrolment,
    primary_guardian: link
      ? {
          name: [link.guardian.title, link.guardian.first_name, link.guardian.last_name].filter(Boolean).join(" "),
          phone: link.guardian.phone,
          relationship: link.relationship,
        }
      : null,
  };
}

/** By surname, like the server. */
function bySurname(a: Pick<Learner, "last_name" | "first_name" | "id">, b: Pick<Learner, "last_name" | "first_name" | "id">) {
  return a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name) || a.id.localeCompare(b.id);
}

/** One page of the list as the server would answer. Null when it asks for learners a device does not keep. */
export function learnerListFromPack(pack: LearnersPack, query: Record<string, string>): LearnerListResponse | null {
  const parsed = learnerListRequestQuerySchema.safeParse(query);
  if (!parsed.success) return null;
  const filters = parsed.data;
  // Learners who left are not here: an empty list would say there are none.
  if (filters.status && !["current", "active", "suspended"].includes(filters.status)) return null;

  const words = (filters.search ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const found = pack.learners.filter((learner) => {
    if (filters.status && filters.status !== "current" && learner.status !== filters.status) return false;
    if (filters.sex && (learner.sex ?? "unknown") !== filters.sex) return false;
    if (filters.house_id && learner.house_id !== filters.house_id) return false;
    const active = learner.enrolments.filter(item => item.status === "active");
    if (filters.not_enrolled_in_year_id && active.some(item => item.academic_year_id === filters.not_enrolled_in_year_id)) return false;
    if ((filters.academic_year_id || filters.level_id || filters.class_group_id) && !active.some(item =>
      (!filters.academic_year_id || item.academic_year_id === filters.academic_year_id)
      && (!filters.level_id || (item.education_level_id ?? "none") === filters.level_id)
      && (!filters.class_group_id || item.class_group_id === filters.class_group_id))) {
      return false;
    }
    const names = [
      learner.first_name,
      learner.middle_name,
      learner.last_name,
      learner.preferred_name,
      learner.admission_number,
    ].map(value => value?.toLowerCase() ?? "");
    return words.every(word => names.some(name => name.includes(word)));
  }).sort(bySurname);

  const start = (filters.page - 1) * filters.page_size;
  return {
    data: found.slice(start, start + filters.page_size).map((learner) => {
      const item = toLearnerListItem(learner);
      const inYear = filters.academic_year_id
        && learner.enrolments.find(entry => entry.status === "active" && entry.academic_year_id === filters.academic_year_id);
      return inYear
        ? {
            ...item,
            current_enrolment: {
              id: inYear.id,
              academic_year_id: inYear.academic_year_id,
              class_group_id: inYear.class_group_id,
              class_name: inYear.class_name,
              education_level_id: inYear.education_level_id,
              level_name: inYear.level_name,
            },
          }
        : item;
    }),
    meta: { total: found.length, page: filters.page, page_size: filters.page_size },
  };
}

/** A class list as the server would answer; null when the device does not have the whole class. */
export function rosterFromPack(pack: LearnersPack, classGroupId: string): ClassRoster | null {
  const classGroup = pack.classes.find(item => item.id === classGroupId);
  if (!classGroup) return null;
  return {
    class_group_id: classGroup.id,
    academic_year_id: classGroup.academic_year_id,
    capacity: classGroup.capacity,
    year_closed: classGroup.year_closed,
    learners: [...pack.learners].sort(bySurname).flatMap((learner) => {
      const enrolment = learner.enrolments.find(item => item.status === "active" && item.class_group_id === classGroupId);
      return enrolment
        ? [
            {
              enrolment_id: enrolment.id,
              learner_id: learner.id,
              admission_number: learner.admission_number,
              first_name: learner.first_name,
              middle_name: learner.middle_name,
              last_name: learner.last_name,
              preferred_name: learner.preferred_name,
              sex: learner.sex,
              status: learner.status,
              photo_version: learner.photo_version,
              enrolled_on: enrolment.enrolled_on,
            },
          ]
        : [];
    }),
  };
}
