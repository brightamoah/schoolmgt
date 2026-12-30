import type { LessonChange, TimetableEntry } from "@athena/contracts";

export function parseCell(key: string): { weekday: number; slot_id: string } {
  const at = key.indexOf(":");
  return {
    weekday: Number(key.slice(0, at)),
    slot_id: key.slice(at + 1),
  };
}

export const cellKeyOf = (item: { weekday: number; slot_id: string }): string => `${item.weekday}:${item.slot_id}`;

function lessonAt(to: string, lesson: TimetableEntry | undefined): LessonChange {
  return {
    ...parseCell(to),
    course_id: lesson?.course_id ?? null,
    teacher_user_id: lesson?.teacher_user_id ?? null,
    room: lesson?.room ?? null,
  };
}

/** Moves a lesson to another square. A lesson that is there comes back the other way. */
export function moveLesson(entries: TimetableEntry[], from: string, to: string): LessonChange[] {
  const moved = entries.find(entry => cellKeyOf(entry) === from);
  if (!moved || from === to) return [];
  return [
    lessonAt(to, moved),
    lessonAt(from, entries.find(entry => cellKeyOf(entry) === to)),
  ];
}

export interface LessonClash {
  kind: "teacher" | "room";
  /** The other class. */
  classId: string;
}

/** Why planned lessons cannot stand: their teacher or room is taken by another class at that time. */
export function findClash(
  planned: LessonChange[],
  everyLesson: TimetableEntry[],
  classId: string,
): LessonClash | null {
  for (const item of planned) {
    if (!item.course_id) continue;
    const room = item.room?.trim().toLowerCase();
    for (const other of everyLesson) {
      if (other.class_group_id === classId || cellKeyOf(other) !== cellKeyOf(item)) continue;
      if (item.teacher_user_id && other.teacher_user_id === item.teacher_user_id) {
        return { kind: "teacher", classId: other.class_group_id };
      }
      if (room && other.room?.toLowerCase() === room) return { kind: "room", classId: other.class_group_id };
    }
  }
  return null;
}
