<script lang="ts" setup>
import type { Activity, Institution, ScheduleWeekPage } from "@athena/contracts";
import { addDays, localDate, weekStart } from "@athena/contracts";

/** One learner's week: their class's lessons and the activities families may see. */
const { learnerId, institution } = defineProps<{
  learnerId: string;
  institution: Pick<Institution, "timezone">;
}>();

const { t, locale } = useI18n();

const today = computed<string>(() => localDate(institution.timezone));
const start = ref<string>(weekStart(today.value));
const activity = ref<Activity | null>(null);
const open = ref<boolean>(false);

const { data, status, error, refresh } = useFetch<{ data: ScheduleWeekPage }>(() => `/api/family/learners/${learnerId}/schedule`, {
  method: "GET",
  key: () => `family-schedule-${learnerId}-${start.value}`,
  query: { date: start },
  lazy: true,
  server: false,
});
const week = computed<ScheduleWeekPage | null>(() => data.value?.data ?? null);

function show(item: Activity) {
  activity.value = item;
  open.value = true;
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex w-full items-center gap-1 sm:w-auto">
      <UButton
        icon="i-lucide-chevron-left"
        color="neutral"
        variant="ghost"
        :aria-label="t('schedule.week.previous')"
        @click="start = addDays(start, -7)"
      />

      <p class="min-w-0 flex-1 text-center text-sm font-medium text-highlighted sm:min-w-44 sm:flex-none sm:text-base">
        {{ formatDayShort(start, locale) }} – {{ formatDay(addDays(start, 6), locale) }}
      </p>

      <UButton
        icon="i-lucide-chevron-right"
        color="neutral"
        variant="ghost"
        :aria-label="t('schedule.week.next')"
        @click="start = addDays(start, 7)"
      />
    </div>

    <AppLoadError
      v-if="error"
      :title="t('schedule.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <SettingsSkeleton
      v-else-if="!week"
      :aria-busy="status === 'pending'"
      :rows="5"
    />

    <AppEmpty
      v-else-if="week.entries.length === 0 && week.activities.length === 0"
      icon="i-lucide-calendar-heart"
      :title="t('family.noSchedule.title')"
      :description="t('family.noSchedule.description')"
      class="surface py-14"
    />

    <ScheduleWeekGrid
      v-else
      :day="week.day"
      :entries="week.entries"
      :classes="week.classes"
      :courses="week.courses"
      :teachers="week.teachers"
      show="class"
      :start="week.week_start"
      :period="week.period"
      :activities="week.activities"
      :today="today"
      :time-zone="institution.timezone"
      @activity="show"
    />

    <ScheduleActivityDetails
      v-if="activity"
      v-model:open="open"
      :activity="activity"
    />
  </div>
</template>
