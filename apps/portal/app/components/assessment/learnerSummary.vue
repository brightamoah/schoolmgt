<script lang="ts" setup>
import type { ReportCard } from "@athena/contracts";

const { learnerId, institutionId } = defineProps<{
  learnerId: string;
  institutionId: string;
}>();

const { t, locale } = useI18n();
const localePath = useLocalePath();

const { data, status, error, refresh } = useFetch<{ data: ReportCard }>(
  () => `/api/learners/${learnerId}/report`,
  {
    method: "GET",
    key: () => `learner-report-${learnerId}`,
    query: { institution_id: institutionId },
    lazy: true,
    getCachedData: getCachedFetchData,
  },
);

const card = computed<ReportCard | null>(() => data.value?.data ?? null);
const loading = computed<boolean>(() => status.value === "pending" && !card.value);
const available = computed<boolean>(() => card.value?.status === "published" && card.value.subjects.length > 0);

const stats = computed(() => {
  const value = card.value;
  if (!value) return [];
  return [
    {
      key: "average",
      label: t("assessment.report.average"),
      value: formatScore(value.average, locale.value),
    },
    {
      key: "passed",
      label: t("assessment.learner.passed"),
      value: t("assessment.learner.passedValue", { passed: value.passed, total: value.subjects.length }),
    },
    ...(value.show_positions
      ? [
          {
            key: "position",
            label: t("assessment.report.position"),
            value: value.position === null
              ? "—"
              : t("assessment.report.positionOf", { position: value.position, total: value.class_size }),
          },
        ]
      : []),
    {
      key: "attendance",
      label: t("assessment.report.attendance"),
      value: value.attendance
        ? t("assessment.report.attendanceValue", { attended: value.attendance.attended, total: value.attendance.counted })
        : "—",
    },
  ];
});

const reportLink = computed(() =>
  localePath({
    path: `/assessment/report/${learnerId}`,
    query: { term: card.value?.period?.id },
  }));
</script>

<template>
  <div v-auto-animate>
    <SettingsSkeleton
      v-if="loading"
      key="loading"
      :rows="3"
    />

    <AppLoadError
      v-else-if="error"
      key="error"
      :title="t('assessment.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <AppEmpty
      v-else-if="!available"
      key="empty"
      size="sm"
      icon="i-lucide-award"
      :title="t('assessment.learner.none')"
      :description="t('assessment.learner.noneHint')"
      class="surface py-10"
    />

    <div
      v-else-if="card"
      key="summary"
      class="space-y-6"
    >
      <div class="flex flex-wrap items-baseline justify-between gap-3">
        <p class="text-sm text-muted">
          {{ [card.period?.name, card.year?.name, card.class?.name].filter(Boolean).join(" · ") }}
        </p>

        <UButton
          :label="t('assessment.learner.openReport')"
          :to="reportLink"
          icon="i-lucide-file-text"
          color="neutral"
          variant="outline"
          size="sm"
        />
      </div>

      <dl class="surface grid grid-cols-2 gap-4 rounded-xl p-5 sm:grid-cols-4">
        <div
          v-for="stat in stats"
          :key="stat.key"
          class="space-y-1"
        >
          <dt class="text-sm text-muted">
            {{ stat.label }}
          </dt>

          <dd class="text-xl font-semibold text-highlighted tabular-nums">
            {{ stat.value }}
          </dd>
        </div>
      </dl>

      <ul class="surface divide-y divide-default rounded-xl">
        <li
          v-for="subject in card.subjects"
          :key="subject.course_id"
          class="flex items-center justify-between gap-3 px-4 py-3"
        >
          <span class="font-medium text-highlighted">{{ subject.name }}</span>

          <span class="flex items-center gap-3 tabular-nums">
            <span class="text-muted">{{ formatScore(subject.total, locale) }}</span>

            <span
              class="w-10 text-end font-semibold"
              :class="gradeTextClass(subject.is_pass)"
            >{{ subject.grade ?? "—" }}</span>
          </span>
        </li>
      </ul>
    </div>
  </div>
</template>
