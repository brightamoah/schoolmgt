<script lang="ts" setup>
import type { LessonChange, StaffOption, TimeSlot, TimetableEntry, TimetablePage } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";

/** Plans a lesson at one or more times. Nothing is saved here: the page saves every change together. */
const { classId, cell, timetable, entries, staff, usualTeachers } = defineProps<{
  classId: string;
  cell: { weekday: number; slot: TimeSlot; entry: TimetableEntry | null };
  timetable: TimetablePage;
  /** The class's week with the changes that are not saved yet. */
  entries: TimetableEntry[];
  staff: StaffOption[];
  /** Who teaches each subject to this class, from its class record. */
  usualTeachers: Map<string, string>;
}>();

const emit = defineEmits<{ change: [changes: LessonChange[]] }>();
const open = defineModel<boolean>("open", { default: false });

const { t, locale } = useI18n();

const NOBODY = "none";
const state = reactive<{ courseId: string; teacherId: string; room: string; times: string[] }>({
  courseId: "",
  teacherId: NOBODY,
  room: "",
  times: [],
});
const timeKey = (weekday: number, slotId: string) => `${weekday}:${slotId}`;

watch(open, (value) => {
  if (!value) return;
  state.courseId = cell.entry?.course_id ?? "";
  state.teacherId = cell.entry?.teacher_user_id ?? NOBODY;
  state.room = cell.entry?.room ?? "";
  state.times = [
    timeKey(cell.weekday, cell.slot.id),
  ];
}, { immediate: true });

const courseItems = computed<SelectMenuItem[]>(() =>
  timetable.courses.map(item => ({ label: item.name, value: item.id })));

/** Free times, and the one that was opened: a subject is usually taught more than once a week. */
const timeItems = computed<SelectMenuItem[]>(() => timetable.day.weekdays.flatMap(weekday =>
  timetable.day.slots.filter(slot => slot.kind === "lesson").flatMap((slot) => {
    const value = timeKey(weekday, slot.id);
    const free = !entries.some(entry => timeKey(entry.weekday, entry.slot_id) === value);
    return free || value === timeKey(cell.weekday, cell.slot.id)
      ? [
          {
            label: `${weekdayName(weekday, locale.value, "short")} · ${slot.name}`,
            value,
          },
        ]
      : [];
  })));

/** Lessons of other classes at the chosen times: they show who and what is taken. */
const sameTime = computed<TimetableEntry[]>(() =>
  timetable.entries.filter(entry =>
    entry.class_group_id !== classId && state.times.includes(timeKey(entry.weekday, entry.slot_id))));
function className(id: string): string {
  return timetable.classes.find(item => item.id === id)?.name ?? "";
}
const roomItems = computed<string[]>(() =>
  mergeSuggestions([
    ...timetable.entries,
    ...entries,
  ].map(entry => entry.room)));
const teacherItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("schedule.lesson.noTeacher"),
    value: NOBODY,
  },
  ...staff.map((person) => {
    const busy = sameTime.value.find(entry => entry.teacher_user_id === person.user_id);
    return {
      label: person.name,
      value: person.user_id,
      avatar: personAvatar(person.user_id, person.name),
      description: busy
        ? t("schedule.lesson.busyWith", {
            class: className(busy.class_group_id),
          })
        : undefined,
      disabled: Boolean(busy),
    };
  }),
]);
const roomClash = computed<string>(() => {
  const room = state.room.trim().toLowerCase();
  const clash = room
    ? sameTime.value.find(entry => entry.room?.toLowerCase() === room)
    : undefined;
  return clash
    ? t("schedule.lesson.roomUsed", {
        class: className(clash.class_group_id),
      })
    : "";
});

function chooseCourse(id: string) {
  state.courseId = id;
  const usual = usualTeachers.get(id);
  if (usual && !sameTime.value.some(entry => entry.teacher_user_id === usual)) state.teacherId = usual;
}

/** Choosing more times can make the teacher busy. */
const teacherClash = computed<string>(() => {
  const busy = sameTime.value.find(entry => entry.teacher_user_id === state.teacherId);
  return busy
    ? t("schedule.lesson.busyWith", {
        class: className(busy.class_group_id),
      })
    : "";
});

function apply(courseId: string | null) {
  emit("change", state.times.map((time) => {
    const [weekday, slotId] = time.split(":") as [string, string];
    return {
      weekday: Number(weekday),
      slot_id: slotId,
      course_id: courseId,
      teacher_user_id: courseId === null || state.teacherId === NOBODY
        ? null
        : state.teacherId,
      room: courseId === null
        ? null
        : state.room.trim() || null,
    };
  }));
  open.value = false;
}

function clear() {
  state.times = [
    timeKey(cell.weekday, cell.slot.id),
  ];
  apply(null);
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="`${className(classId)} · ${weekdayName(cell.weekday, locale)}`"
    :description="`${cell.slot.name}, ${formatClockRange(cell.slot.starts_at, cell.slot.ends_at, locale)}`"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-4"
        @submit="apply(state.courseId)"
      >
        <UFormField
          :label="t('schedule.lesson.subject')"
          required
        >
          <USelectMenu
            :model-value="state.courseId || undefined"
            :items="courseItems"
            value-key="value"
            :placeholder="t('schedule.lesson.chooseSubject')"
            class="w-full"
            @update:model-value="chooseCourse(String($event))"
          />
        </UFormField>

        <UFormField
          :label="t('schedule.lesson.times')"
          :description="t('schedule.lesson.timesHint')"
          required
        >
          <USelectMenu
            v-model="state.times"
            :items="timeItems"
            value-key="value"
            multiple
            :placeholder="t('placeholders.choose')"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('schedule.lesson.teacher')"
          :error="teacherClash || undefined"
        >
          <USelectMenu
            v-model="state.teacherId"
            :items="teacherItems"
            :avatar="chosenAvatar(teacherItems, state.teacherId)"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('schedule.lesson.room')"
          :error="roomClash || undefined"
        >
          <FormSuggestInput
            v-model="state.room"
            :suggestions="roomItems"
            :placeholder="t('placeholders.room')"
            :maxlength="60"
          />
        </UFormField>

        <div class="flex flex-wrap justify-end gap-2 pt-2">
          <UButton
            v-if="cell.entry"
            :label="t('schedule.lesson.clear')"
            icon="i-lucide-trash-2"
            color="error"
            variant="ghost"
            class="me-auto"
            @click="clear"
          />

          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="state.times.length > 1 ? t('schedule.lesson.applyMany', { count: state.times.length }) : t('schedule.lesson.apply')"
            :disabled="!state.courseId || state.times.length === 0 || Boolean(roomClash || teacherClash)"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
