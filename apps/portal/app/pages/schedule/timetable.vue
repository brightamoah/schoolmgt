<script lang="ts" setup>
import type { ClassGroup, Institution, StaffOption, TimeSlot, TimetableEntry, TimetablePage } from "@athena/contracts";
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
const entries = computed<TimetableEntry[]>(() =>
  (timetable.value?.entries ?? []).filter(entry => entry.class_group_id === classId.value));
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

/** Puts the saved lesson into the page's data, so the grid does not have to reload. */
function replaceLesson(entry: TimetableEntry | null) {
  const page = timetable.value;
  const target = cell.value;
  if (!page || !target) return;
  const person = staffData.value?.data.find(item => item.user_id === entry?.teacher_user_id);
  data.value = {
    data: {
      ...page,
      entries: [
        ...page.entries.filter(item =>
          !(item.class_group_id === classId.value && item.weekday === target.weekday && item.slot_id === target.slot.id)),
        ...(entry
          ? [entry]
          : []),
      ],
      teachers: person && !page.teachers.some(item => item.id === person.user_id)
        ? [
            ...page.teachers,
            { id: person.user_id, name: person.name },
          ]
        : page.teachers,
    },
  };
}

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
      <div class="flex flex-wrap items-center gap-2">
        <USelectMenu
          v-model="termId"
          :items="termItems"
          value-key="value"
          :loading="loadingTerms"
          :aria-label="t('schedule.timetable.term')"
          class="w-52"
        />

        <USelectMenu
          v-model="classId"
          :items="classItems"
          value-key="value"
          :disabled="classItems.length === 0"
          :aria-label="terms.class"
          class="w-52"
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
          :disabled="!timetable.published && timetable.entries.length === 0"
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

      <UEmpty
        v-else-if="!loadingTerms && !termId"
        key="no-term"
        variant="naked"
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

      <UEmpty
        v-else-if="timetable.day.slots.length === 0"
        key="no-day"
        variant="naked"
        :title="t('schedule.week.noDay.title')"
        :description="t('schedule.week.noDay.manager')"
        :actions="[{ label: t('schedule.week.noDay.action'), to: localePath('/schedule/day'), icon: 'i-lucide-clock' }]"
        class="surface py-16"
      />

      <UEmpty
        v-else-if="timetable.classes.length === 0"
        key="no-class"
        variant="naked"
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
          :teachers="timetable.teachers"
          show="class"
          :editable="!closed"
          @pick="edit"
        />
      </div>
    </div>

    <ScheduleLessonForm
      v-if="cell && timetable"
      v-model:open="formOpen"
      :institution-id="institution.id"
      :class-id="classId"
      :cell="cell"
      :timetable="timetable"
      :staff="staffData?.data ?? []"
      :usual-teachers="usualTeachers"
      @saved="replaceLesson"
    />
  </div>
</template>
