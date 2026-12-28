<script lang="ts" setup>
import type { Institution, ScheduleWeekPage } from "@athena/contracts";
import type { SelectMenuItem, TabsItem } from "@nuxt/ui";
import { addDays, localDate, weekStart } from "@athena/contracts";

const { institution } = defineProps<{ institution: Institution }>();

const { t, locale } = useI18n();
const localePath = useLocalePath();
const { user } = useUserSession();
const { can } = usePermissions();
const terms = useAcademicTerms();
const dialogs = useTemplateRef("dialogs");

type View = "class" | "teacher" | "room";

const today = computed<string>(() => localDate(institution.timezone));
const start = ref<string>(weekStart(today.value));

const { data, status, error, refresh } = useFetch<{ data: ScheduleWeekPage }>("/api/schedule/week", {
  method: "GET",
  key: () => `schedule-week-${institution.id}-${start.value}`,
  query: {
    institution_id: computed(() => institution.id),
    date: start,
  },
  lazy: true,
});

const week = computed<ScheduleWeekPage | null>(() => data.value?.data ?? null);
const loading = computed<boolean>(() => status.value === "pending" && !week.value);

const rooms = computed<string[]>(() => {
  const byKey = new Map((week.value?.entries ?? []).flatMap(entry => (entry.room
    ? [
        [
          entry.room.toLowerCase(),
          entry.room,
        ] as const,
      ]
    : [])));
  return [
    ...byKey.values(),
  ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
});

const chosenView = ref<View | null>(null);
const picked = reactive<Record<View, string>>({ class: "", teacher: "", room: "" });

/** Teachers start on their own week, everyone else on the first class. */
const view = computed<View>({
  get: () => chosenView.value
    ?? (week.value?.teachers.some(item => item.id === user.value?.id)
      ? "teacher"
      : "class"),
  set: (value) => {
    chosenView.value = value;
  },
});
const items = computed<SelectMenuItem[]>(() => {
  if (view.value === "room") {
    return rooms.value.map(room => ({
      label: room,
      value: room.toLowerCase(),
    }));
  }
  const list = view.value === "class"
    ? week.value?.classes ?? []
    : [
        ...week.value?.teachers ?? [],
      ].sort((a, b) => a.name.localeCompare(b.name));
  return list.map(item => ({
    label: item.name,
    value: item.id,
    ...(view.value === "teacher"
      ? {
          avatar: personAvatar(item.id, item.name),
        }
      : {}),
  }));
});
const selected = computed<string>({
  get: () => {
    const values = items.value.map(item => (item as { value: string }).value);
    const wanted = picked[view.value] || (view.value === "teacher"
      ? user.value?.id ?? ""
      : "");
    return values.includes(wanted)
      ? wanted
      : values[0] ?? "";
  },
  set: (value) => {
    picked[view.value] = value;
  },
});

/** On paper the choice above the week is not printed, so its name goes beside the dates. */
const selectedName = computed<string>(() =>
  (items.value as { label: string; value: string }[]).find(item => item.value === selected.value)?.label ?? "");

const viewItems = computed<TabsItem[]>(() => [
  { label: terms.value.class, value: "class" },
  {
    label: t("schedule.week.teacher"),
    value: "teacher",
  },
  {
    label: t("schedule.week.room"),
    value: "room",
  },
]);

const entries = computed(() => (week.value?.entries ?? []).filter((entry) => {
  if (view.value === "class") return entry.class_group_id === selected.value;
  if (view.value === "teacher") return entry.teacher_user_id === selected.value;
  return entry.room?.toLowerCase() === selected.value;
}));
/** A class sees its own activities and the whole school's; the other views see everything. */
const activities = computed(() => (week.value?.activities ?? []).filter(item =>
  view.value !== "class" || !item.class_group_id || item.class_group_id === selected.value));

const rangeLabel = computed<string>(() =>
  `${formatDayShort(start.value, locale.value)} – ${formatDay(addDays(start.value, 6), locale.value)}`);
const isDraft = computed<boolean>(() => Boolean(week.value?.period && !week.value.published));

useHead({
  style: [
    {
      key: "timetable-paper",
      innerHTML: "@page { size: A4 landscape; margin: 10mm; }",
      tagPriority: "low",
    },
  ],
});
</script>

<template>
  <div class="timetable-sheet space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex w-full flex-wrap items-center gap-1 sm:w-auto">
        <UButton
          icon="i-lucide-chevron-left"
          color="neutral"
          variant="ghost"
          :aria-label="t('schedule.week.previous')"
          class="print:hidden"
          @click="start = addDays(start, -7)"
        />

        <h2 class="min-w-0 flex-1 text-center text-base font-semibold tracking-tight text-highlighted sm:min-w-48 sm:flex-none sm:text-lg">
          <span class="hidden print:inline">{{ selectedName }} · </span>{{ rangeLabel }}
        </h2>

        <UButton
          icon="i-lucide-chevron-right"
          color="neutral"
          variant="ghost"
          :aria-label="t('schedule.week.next')"
          class="print:hidden"
          @click="start = addDays(start, 7)"
        />

        <UButton
          v-if="start !== weekStart(today)"
          :label="t('schedule.week.thisWeek')"
          color="neutral"
          variant="outline"
          size="sm"
          class="print:hidden"
          @click="start = weekStart(today)"
        />
      </div>

      <div class="flex w-full flex-wrap items-center gap-2 sm:w-auto print:hidden">
        <UTabs
          v-model="view"
          :items="viewItems"
          :content="false"
          size="sm"
        />

        <USelectMenu
          v-model="selected"
          :items="items"
          :avatar="chosenAvatar(items, selected)"
          value-key="value"
          :disabled="items.length === 0"
          :aria-label="t('schedule.week.choose')"
          class="min-w-44 flex-1 sm:w-52 sm:flex-none"
        />

        <AppPdfActions
          compact
          sheets=".timetable-sheet"
          :name="[selectedName, rangeLabel].filter(Boolean).join(' ')"
          :options="{ landscape: true, margin: 10, layoutWidth: 1180, onePage: true }"
        />
      </div>
    </div>

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="6"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('schedule.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="week && week.day.slots.length === 0 && week.activities.length === 0"
        key="empty"
        icon="i-lucide-clock"
        :title="t('schedule.week.noDay.title')"
        :description="can('schedule.manage') ? t('schedule.week.noDay.manager') : t('schedule.week.noDay.description')"
        :actions="can('schedule.manage') ? [{ label: t('schedule.week.noDay.action'), to: localePath('/schedule/day'), icon: 'i-lucide-clock' }] : []"
        class="surface py-16"
      />

      <div
        v-else-if="week"
        key="week"
        class="space-y-4"
      >
        <UAlert
          v-if="!week.period"
          color="neutral"
          variant="subtle"
          icon="i-lucide-calendar-off"
          :title="t('schedule.week.noTerm')"
        />

        <UAlert
          v-else-if="isDraft"
          color="warning"
          variant="subtle"
          icon="i-lucide-pencil-ruler"
          :title="can('schedule.manage') ? t('schedule.week.draftManager') : t('schedule.week.draft')"
        />

        <ScheduleWeekGrid
          :day="week.day"
          :entries="entries"
          :classes="week.classes"
          :courses="week.courses"
          :teachers="week.teachers"
          :show="view"
          :start="week.week_start"
          :period="week.period"
          :activities="activities"
          :today="today"
          :time-zone="institution.timezone"
          @activity="dialogs?.show($event)"
        />
      </div>
    </div>

    <ScheduleActivityDialogs
      ref="dialogs"
      :institution-id="institution.id"
      @changed="refresh()"
    />
  </div>
</template>
