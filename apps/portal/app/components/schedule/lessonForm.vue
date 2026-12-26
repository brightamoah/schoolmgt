<script lang="ts" setup>
import type { StaffOption, TimeSlot, TimetableEntry, TimetablePage } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";

const { institutionId, classId, cell, timetable, staff, usualTeachers } = defineProps<{
  institutionId: string;
  classId: string;
  cell: { weekday: number; slot: TimeSlot; entry: TimetableEntry | null };
  timetable: TimetablePage;
  staff: StaffOption[];
  /** Who teaches each subject to this class, from its class record. */
  usualTeachers: Map<string, string>;
}>();

const emit = defineEmits<{ saved: [entry: TimetableEntry | null] }>();
const open = defineModel<boolean>("open", { default: false });

const { t, locale } = useI18n();
const confirmSave = useConfirmSave();
const confirm = useConfirm();
const { run, pending } = useApiAction();

const NOBODY = "none";
const state = reactive<{ courseId: string; teacherId: string; room: string }>({ courseId: "", teacherId: NOBODY, room: "" });

watch(open, (value) => {
  if (!value) return;
  state.courseId = cell.entry?.course_id ?? "";
  state.teacherId = cell.entry?.teacher_user_id ?? NOBODY;
  state.room = cell.entry?.room ?? "";
}, { immediate: true });

const courseItems = computed<SelectMenuItem[]>(() =>
  timetable.courses.map(item => ({ label: item.name, value: item.id })));

/** Lessons of other classes at the same time: they show who and what is taken. */
const sameTime = computed<TimetableEntry[]>(() =>
  timetable.entries.filter(entry =>
    entry.weekday === cell.weekday && entry.slot_id === cell.slot.id && entry.class_group_id !== classId));
function className(id: string): string {
  return timetable.classes.find(item => item.id === id)?.name ?? "";
}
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

async function save(courseId: string | null) {
  if (cell.entry) {
    const confirmed = courseId
      ? await confirmSave(cell.slot.name)
      : await confirm({
          type: "delete",
          title: t("confirm.lesson.title"),
          description: t("confirm.lesson.description"),
        });
    if (!confirmed) return;
  }
  const result = await run(() => $fetch<{ data: TimetableEntry | null }>("/api/schedule/timetable/lesson", {
    method: "PUT",
    body: {
      institution_id: institutionId,
      academic_period_id: timetable.period?.id,
      class_group_id: classId,
      slot_id: cell.slot.id,
      weekday: cell.weekday,
      course_id: courseId,
      teacher_user_id: state.teacherId === NOBODY
        ? null
        : state.teacherId,
      room: state.room,
    },
  }));
  if (result) {
    emit("saved", result.data);
    open.value = false;
  }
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
        @submit="save(state.courseId)"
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

        <UFormField :label="t('schedule.lesson.teacher')">
          <USelectMenu
            v-model="state.teacherId"
            :items="teacherItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('schedule.lesson.room')"
          :error="roomClash || undefined"
        >
          <UInput
            v-model="state.room"
            :placeholder="t('placeholders.room')"
            :maxlength="60"
            class="w-full"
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
            :disabled="pending"
            @click="save(null)"
          />

          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t('common.save')"
            :loading="pending"
            :disabled="!state.courseId || Boolean(roomClash)"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
