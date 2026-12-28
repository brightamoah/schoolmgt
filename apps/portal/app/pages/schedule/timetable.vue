<script lang="ts" setup>
import type { ClassGroup, Institution, LessonChange, StaffOption, TimeSlot, TimetableEntry, TimetablePage } from "@athena/contracts";
import type { DropdownMenuItem, SelectMenuItem } from "@nuxt/ui";

const { institution } = defineProps<{ institution: Institution }>();
definePageMeta({
  middleware: ["auth", "permission"],
  permission: "schedule.manage",
});
const { t } = useI18n();
const localePath = useLocalePath();
const terms = useAcademicTerms();
const confirm = useConfirm();
const { run, pending } = useApiAction();
const { items: termItems, defaultId, find, loading: loadingTerms } = useAssessmentPeriods(() => institution);

const chosenTerm = ref<string>("");
const termId = computed<string>({
  get: () => chosenTerm.value || (defaultId.value ?? ""),
  set: (value) => {
    chosenTerm.value = value;
  },
});
const term = computed(() => find(termId.value));

const { data, error, refresh } = useFetch<{ data: TimetablePage }>("/api/schedule/timetable", {
  method: "GET",
  key: () => `schedule-timetable-${institution.id}-${termId.value}`,
  query: {
    institution_id: computed(() => institution.id),
    academic_period_id: termId,
  },
  lazy: true,
  server: false,
  immediate: false,
  watch: false,
});
watch(termId, (id) => {
  if (id) void refresh();
}, { immediate: true });
/** Never show one term's lessons under another term's name. */
const timetable = computed<TimetablePage | null>(() => {
  const value = data.value?.data ?? null;
  return value?.period?.id === termId.value
    ? value
    : null;
});

const { data: classData } = useFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
  method: "GET",
  key: () => `schedule-classes-${institution.id}`,
  query: {
    institution_id: computed(() => institution.id),
  },
  lazy: true,
});
const { data: staffData } = useFetch<{ data: StaffOption[] }>("/api/academics/staff", {
  method: "GET",
  key: "academic-staff",
  lazy: true,
});

const chosenClass = ref<string>("");
const classId = computed<string>({
  get: () => (timetable.value?.classes.some(item => item.id === chosenClass.value)
    ? chosenClass.value
    : timetable.value?.classes[0]?.id ?? ""),
  set: (value) => {
    chosenClass.value = value;
  },
});
const classItems = computed<SelectMenuItem[]>(() => (timetable.value?.classes ?? []).map((item) => {
  const lessons = timetable.value?.entries.filter(entry => entry.class_group_id === item.id).length ?? 0;
  return {
    label: item.name,
    value: item.id,
    description: t("schedule.timetable.lessons", { count: lessons }, lessons),
  };
}));
const savedEntries = computed<TimetableEntry[]>(() =>
  (timetable.value?.entries ?? []).filter(entry => entry.class_group_id === classId.value));

/** Changes to this class's week that are not saved yet, by day and time. */
const changes = ref<Record<string, LessonChange>>({});
const cellKey = (item: { weekday: number; slot_id: string }) => `${item.weekday}:${item.slot_id}`;
const changeCount = computed<number>(() => Object.keys(changes.value).length);

/** The week as it will be once the changes are saved. */
const entries = computed<TimetableEntry[]>(() => [
  ...savedEntries.value.filter(entry => !(cellKey(entry) in changes.value)),
  ...Object.values(changes.value).flatMap(change => change.course_id
    ? [
        {
          id: `new-${cellKey(change)}`,
          class_group_id: classId.value,
          slot_id: change.slot_id,
          weekday: change.weekday,
          course_id: change.course_id,
          teacher_user_id: change.teacher_user_id,
          room: change.room,
        },
      ]
    : []),
]);

function sameLesson(change: LessonChange, saved: TimetableEntry | undefined): boolean {
  return change.course_id === (saved?.course_id ?? null)
    && change.teacher_user_id === (saved?.teacher_user_id ?? null)
    && change.room === (saved?.room ?? null);
}

/** Changing something back is no change. */
function change(items: LessonChange[]) {
  const next = { ...changes.value };
  for (const item of items) {
    const key = cellKey(item);
    if (sameLesson(item, savedEntries.value.find(entry => cellKey(entry) === key))) delete next[key];
    else next[key] = item;
  }
  changes.value = next;
}

const draft = useDraft<LessonChange[]>({
  name: () => termId.value && classId.value
    ? `timetable:${termId.value}:${classId.value}`
    : null,
  enabled: () => timetable.value !== null,
  read: () => changeCount.value > 0
    ? Object.values(changes.value)
    : null,
  restore: (kept) => {
    // Times and subjects may have been removed since.
    const page = timetable.value;
    change(kept.filter(item =>
      page?.day.weekdays.includes(item.weekday)
      && page.day.slots.some(slot => slot.id === item.slot_id && slot.kind === "lesson")
      && (item.course_id === null || page.courses.some(course => course.id === item.course_id))));
  },
});
// Each class and term keeps its own changes.
watch([termId, classId], () => {
  changes.value = {};
}, { flush: "sync" });

function discard() {
  draft.clear();
  changes.value = {};
}

async function saveAll() {
  const result = await run(() => $fetch("/api/schedule/timetable/lesson", {
    method: "PUT",
    body: {
      institution_id: institution.id,
      academic_period_id: termId.value,
      class_group_id: classId.value,
      lessons: Object.values(changes.value),
    },
  }));
  if (!result) return;
  await refresh();
  discard();
}
const usualTeachers = computed(() => new Map(
  (classData.value?.data.find(item => item.id === classId.value)?.subject_teachers ?? [])
    .map(item => [item.course_id, item.user_id]),
));
const closed = computed<boolean>(() => term.value?.period.status === "closed");

const cell = ref<{ weekday: number; slot: TimeSlot; entry: TimetableEntry | null } | null>(null);
const formOpen = ref<boolean>(false);
function edit(target: { weekday: number; slot: TimeSlot; entry: TimetableEntry | null }) {
  cell.value = target;
  formOpen.value = true;
}

/** Names of teachers who are only in the changes so far. */
const teachers = computed(() => {
  const known = timetable.value?.teachers ?? [];
  const added = new Set(Object.values(changes.value).flatMap(item => item.teacher_user_id ?? []));
  return [
    ...known,
    ...(staffData.value?.data ?? [])
      .filter(person => added.has(person.user_id) && !known.some(item => item.id === person.user_id))
      .map(person => ({ id: person.user_id, name: person.name })),
  ];
});

async function setPublished(published: boolean) {
  const confirmed = await confirm(published
    ? {
        title: t("confirm.publishTimetable.title"),
        description: t("confirm.publishTimetable.description"),
        confirmLabel: t("confirm.publishTimetable.action"),
      }
    : {
        type: "warning",
        title: t("schedule.timetable.hideConfirm.title"),
        description: t("schedule.timetable.hideConfirm.description"),
        confirmLabel: t("schedule.timetable.hide"),
      });
  if (!confirmed) return;
  const result = await run(() => $fetch("/api/schedule/timetable/publish", {
    method: "POST",
    body: { institution_id: institution.id, academic_period_id: termId.value, published },
  }));
  if (result) void refresh();
}

const copyItems = computed<DropdownMenuItem[]>(() =>
  (term.value?.year.periods ?? [])
    .filter(period => period.id !== termId.value)
    .map(period => ({
      label: t("schedule.timetable.copyFrom", { term: period.name }),
      icon: "i-lucide-copy",
      onSelect: () => copy(period.id),
    })));
async function copy(fromId: string) {
  const confirmed = await confirm({
    title: t("confirm.copyTimetable.title"),
    description: t("confirm.copyTimetable.description"),
    confirmLabel: t("confirm.copyTimetable.action"),
  });
  if (!confirmed) return;
  const result = await run(() => $fetch<{ data: { copied: number } }>("/api/schedule/timetable/copy", {
    method: "POST",
    body: { institution_id: institution.id, from_period_id: fromId, to_period_id: termId.value },
  }));
  if (result) void refresh();
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex w-full flex-wrap items-center gap-2 sm:w-auto">
        <USelectMenu
          v-model="termId"
          :items="termItems"
          value-key="value"
          :loading="loadingTerms"
          :aria-label="t('schedule.timetable.term')"
          class="w-full sm:w-52"
        />

        <USelectMenu
          v-model="classId"
          :items="classItems"
          value-key="value"
          :disabled="classItems.length === 0"
          :aria-label="terms.class"
          class="w-full sm:w-52"
        />
      </div>

      <div
        v-if="timetable"
        class="flex flex-wrap items-center gap-2"
      >
        <UBadge
          :label="timetable.published ? t('schedule.timetable.statusPublished') : t('schedule.timetable.statusDraft')"
          :color="timetable.published ? 'success' : 'neutral'"
          variant="subtle"
        />

        <UDropdownMenu
          v-if="timetable.entries.length === 0 && copyItems.length > 0 && !closed"
          :items="copyItems"
        >
          <UButton
            :label="t('schedule.timetable.copy')"
            icon="i-lucide-copy"
            color="neutral"
            variant="outline"
            :loading="pending"
          />
        </UDropdownMenu>

        <UButton
          :label="timetable.published ? t('schedule.timetable.hide') : t('schedule.timetable.publish')"
          :icon="timetable.published ? 'i-lucide-eye-off' : 'i-lucide-send'"
          :color="timetable.published ? 'neutral' : 'primary'"
          :variant="timetable.published ? 'outline' : 'solid'"
          :loading="pending"
          :disabled="changeCount > 0 || (!timetable.published && timetable.entries.length === 0)"
          @click="setPublished(!timetable.published)"
        />
      </div>
    </div>

    <div v-auto-animate>
      <AppLoadError
        v-if="error"
        key="error"
        :title="t('schedule.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="!loadingTerms && !termId"
        key="no-term"
        icon="i-lucide-calendar-range"
        :title="t('schedule.timetable.noTerm.title')"
        :description="t('schedule.timetable.noTerm.description')"
        :actions="[{ label: t('schedule.timetable.noTerm.action'), to: localePath('/academics'), icon: 'i-lucide-calendar-range' }]"
        class="surface py-16"
      />

      <SettingsSkeleton
        v-else-if="!timetable"
        key="loading"
        :rows="6"
      />

      <AppEmpty
        v-else-if="timetable.day.slots.length === 0"
        key="no-day"
        icon="i-lucide-clock"
        :title="t('schedule.week.noDay.title')"
        :description="t('schedule.week.noDay.manager')"
        :actions="[{ label: t('schedule.week.noDay.action'), to: localePath('/schedule/day'), icon: 'i-lucide-clock' }]"
        class="surface py-16"
      />

      <AppEmpty
        v-else-if="timetable.classes.length === 0"
        key="no-class"
        icon="i-lucide-calendar-days"
        :title="t('schedule.timetable.noClass.title')"
        :description="t('schedule.timetable.noClass.description')"
        :actions="[{ label: terms.classes, to: localePath('/academics/classes'), icon: 'i-lucide-users-round' }]"
        class="surface py-16"
      />

      <div
        v-else
        key="grid"
        class="space-y-3"
      >
        <p class="text-sm text-muted">
          {{ closed ? t("schedule.timetable.closed") : timetable.published ? t("schedule.timetable.liveHint") : t("schedule.timetable.draftHint") }}
        </p>

        <ScheduleWeekGrid
          :day="timetable.day"
          :entries="entries"
          :classes="timetable.classes"
          :courses="timetable.courses"
          :teachers="teachers"
          :unsaved="Object.keys(changes)"
          show="class"
          :editable="!closed"
          @pick="edit"
        />

        <div
          v-if="changeCount > 0"
          class="sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-3 surface px-4 py-3 animate-rise"
        >
          <div class="me-auto space-y-0.5">
            <p class="text-sm font-medium text-highlighted">
              {{ t("schedule.timetable.unsaved", { count: changeCount }, changeCount) }}
            </p>

            <FormDraftStatus
              :status="draft.status.value"
              @discard="discard"
            />
          </div>

          <UButton
            :label="t('schedule.timetable.saveAll')"
            icon="i-lucide-check"
            :loading="pending"
            @click="saveAll"
          />
        </div>
      </div>
    </div>

    <ScheduleLessonForm
      v-if="cell && timetable"
      v-model:open="formOpen"
      :class-id="classId"
      :cell="cell"
      :timetable="timetable"
      :entries="entries"
      :staff="staffData?.data ?? []"
      :usual-teachers="usualTeachers"
      @change="change"
    />
  </div>
</template>
