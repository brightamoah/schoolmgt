import { z } from "zod";
import {
  apiEnvelopeSchema,
  institutionScopeSchema,
  isoDateSchema,
  optionalTextSchema,
  uuidV7Schema,
} from "../common";
import { activitySchema } from "./activities";
import { clockTimeSchema, slotProblems } from "./rules";

export const slotKindSchema = z.enum(["lesson", "break", "assembly"]);
export type SlotKind = z.infer<typeof slotKindSchema>;

/** ISO weekday: 1 = Monday, 7 = Sunday. */
export const weekdaySchema = z.number().int().min(1).max(7);

export const timeSlotSchema = z.object({
  id: uuidV7Schema,
  name: z.string().min(1),
  kind: slotKindSchema,
  starts_at: clockTimeSchema,
  ends_at: clockTimeSchema,
});
export type TimeSlot = z.infer<typeof timeSlotSchema>;

/** The shape of a school week. `slots` is empty until the school sets up its day. */
export const schoolDaySchema = z.object({
  weekdays: z.array(weekdaySchema),
  slots: z.array(timeSlotSchema),
});
export type SchoolDay = z.infer<typeof schoolDaySchema>;
export const schoolDayResponseSchema = apiEnvelopeSchema(schoolDaySchema);

export const schoolDayQuerySchema = z.object({ institution_id: uuidV7Schema });

export const DEFAULT_WEEKDAYS: readonly number[] = [1, 2, 3, 4, 5];

const schoolDayFields = {
  weekdays: z.array(weekdaySchema).min(1).max(7).transform(days => [
    ...new Set(days),
  ].sort((a, b) => a - b)),
  slots: z.array(z.object({
    /** Set for a slot that already exists, so its lessons stay in place. */
    id: uuidV7Schema.nullish().transform(value => value ?? null),
    name: z.string().trim().min(1).max(60),
    kind: slotKindSchema,
    starts_at: clockTimeSchema,
    ends_at: clockTimeSchema,
  })).min(1).max(24),
};

function checkSlots(input: { slots: { starts_at: string; ends_at: string }[] }, ctx: z.RefinementCtx) {
  for (const problem of slotProblems(input.slots)) {
    ctx.addIssue({
      code: "custom",
      path: ["slots", problem.index],
      message: problem.reason,
    });
  }
}

export const saveSchoolDayRequestSchema = z
  .object({ institution_id: uuidV7Schema, ...schoolDayFields })
  .superRefine(checkSlots);
export const saveSchoolDayWithTenantRequestSchema = z
  .object({
    ...institutionScopeSchema.shape,
    ...schoolDayFields,
  })
  .superRefine(checkSlots);
export type SaveSchoolDayInput = z.infer<typeof saveSchoolDayRequestSchema>;

export const timetableEntrySchema = z.object({
  id: uuidV7Schema,
  class_group_id: uuidV7Schema,
  slot_id: uuidV7Schema,
  weekday: weekdaySchema,
  course_id: uuidV7Schema,
  teacher_user_id: uuidV7Schema.nullable(),
  room: z.string().nullable(),
});
export type TimetableEntry = z.infer<typeof timetableEntrySchema>;

const namedSchema = z.object({
  id: uuidV7Schema,
  name: z.string(),
});
export type NamedItem = z.infer<typeof namedSchema>;

/** How many colours the schedule has; `tone` picks one. */
export const SCHEDULE_TONES = 8;
const scheduledCourseSchema = namedSchema.extend({
  /** Same subject, same colour, for everyone and in every view. */
  tone: z.number().int().min(0).max(SCHEDULE_TONES - 1),
});
export type ScheduledCourse = z.infer<typeof scheduledCourseSchema>;

const periodSchema = z.object({
  id: uuidV7Schema,
  name: z.string(),
  starts_on: isoDateSchema,
  ends_on: isoDateSchema,
});

const timetableFields = {
  day: schoolDaySchema,
  /** The term in question; null when the date falls outside every term. */
  period: periodSchema.nullable(),
  published: z.boolean(),
  /** Empty for people who may not see an unpublished timetable. */
  entries: z.array(timetableEntrySchema),
  classes: z.array(namedSchema),
  courses: z.array(scheduledCourseSchema),
};

export const timetableSchema = z.object(timetableFields);
export type Timetable = z.infer<typeof timetableSchema>;
export const timetableResponseSchema = apiEnvelopeSchema(timetableSchema);

/** One week of the school: the term's lessons plus the activities that touch it. */
export const scheduleWeekSchema = z.object({
  ...timetableFields,
  week_start: isoDateSchema,
  activities: z.array(activitySchema),
});
export type ScheduleWeek = z.infer<typeof scheduleWeekSchema>;
export const scheduleWeekResponseSchema = apiEnvelopeSchema(scheduleWeekSchema);

/** What the browser gets: teacher names come from identity-service. */
export type TimetablePage = Timetable & { teachers: NamedItem[] };
export type ScheduleWeekPage = ScheduleWeek & { teachers: NamedItem[] };

export const scheduleWeekQuerySchema = z.object({ institution_id: uuidV7Schema, date: isoDateSchema });
export const scheduleWeekWithTenantQuerySchema = z.object({
  ...institutionScopeSchema.shape,
  date: isoDateSchema,
  /** `1` for people who manage the schedule: they also see drafts. */
  drafts: z.enum(["0", "1"]).default("0"),
});

export const familyScheduleQuerySchema = z.object({ date: isoDateSchema });
export const familyScheduleWithTenantQuerySchema = z.object({
  ...institutionScopeSchema.shape,
  user_id: uuidV7Schema,
  date: isoDateSchema,
});

export const timetableQuerySchema = z.object({ institution_id: uuidV7Schema, academic_period_id: uuidV7Schema });
export const timetableWithTenantQuerySchema = z.object({
  ...institutionScopeSchema.shape,
  academic_period_id: uuidV7Schema,
});

/** Lessons of a class changed at once: a full week fits. */
export const MAX_LESSON_CHANGES = 100;

const lessonChangeSchema = z.object({
  slot_id: uuidV7Schema,
  weekday: weekdaySchema,
  /** `null` empties the cell. */
  course_id: uuidV7Schema.nullable(),
  teacher_user_id: uuidV7Schema.nullish().transform(value => value ?? null),
  room: optionalTextSchema(60),
});
export type LessonChange = z.infer<typeof lessonChangeSchema>;

const lessonFields = {
  academic_period_id: uuidV7Schema,
  class_group_id: uuidV7Schema,
  /** Saved together or not at all. */
  lessons: z.array(lessonChangeSchema).min(1).max(MAX_LESSON_CHANGES).refine(
    lessons => new Set(lessons.map(lesson => `${lesson.weekday}:${lesson.slot_id}`)).size === lessons.length,
    { message: "Each day and time can be used once." },
  ),
};

export const setLessonsRequestSchema = z.object({ institution_id: uuidV7Schema, ...lessonFields });
export const setLessonsWithTenantRequestSchema = z.object({
  ...institutionScopeSchema.shape,
  ...lessonFields,
});
export type SetLessonsInput = z.infer<typeof setLessonsRequestSchema>;
/** The filled cells; emptied ones are left out. */
export const setLessonsResponseSchema = apiEnvelopeSchema(z.array(timetableEntrySchema));

const publishFields = {
  academic_period_id: uuidV7Schema,
  published: z.boolean(),
};
export const publishTimetableRequestSchema = z.object({ institution_id: uuidV7Schema, ...publishFields });
export const publishTimetableWithTenantRequestSchema = z.object({
  ...institutionScopeSchema.shape,
  ...publishFields,
  actor_user_id: uuidV7Schema,
});
export const publishTimetableResponseSchema = apiEnvelopeSchema(z.object({
  published: z.boolean(),
}));

const copyFields = { from_period_id: uuidV7Schema, to_period_id: uuidV7Schema };
export const copyTimetableRequestSchema = z.object({ institution_id: uuidV7Schema, ...copyFields });
export const copyTimetableWithTenantRequestSchema = z.object({
  ...institutionScopeSchema.shape,
  ...copyFields,
});
export const copyTimetableResponseSchema = apiEnvelopeSchema(z.object({
  copied: z.number().int().nonnegative(),
}));
