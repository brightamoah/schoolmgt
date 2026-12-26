<script lang="ts" setup>
import type { LearnerAttendance } from "@athena/contracts";

/** One learner's attendance, for staff and for the family pages. */
const { summary } = defineProps<{ summary: LearnerAttendance }>();

const { t, locale } = useI18n();

const stats = computed(() => {
  const totals = summary.totals;
  return [
    {
      key: "attended",
      value: totals.attended,
      icon: "i-lucide-check",
      text: "text-success",
    },
    {
      key: "late",
      value: totals.counts.late,
      icon: "i-lucide-clock-alert",
      text: "text-warning",
    },
    {
      key: "unauthorised",
      value: totals.unauthorised,
      icon: "i-lucide-x",
      text: "text-error",
    },
    {
      key: "authorised",
      value: totals.authorised,
      icon: "i-lucide-file-check",
      text: "text-info",
    },
  ];
});

function formatRate(rate: number | null): string {
  return rate === null
    ? "—"
    : `${new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(rate)}%`;
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-baseline justify-between gap-3">
      <p class="text-sm text-muted">
        {{ summary.period?.name ?? t("attendance.learner.range", { from: formatDay(summary.from, locale), to: formatDay(summary.to, locale) }) }}
      </p>
    </div>

    <div class="surface grid gap-6 rounded-xl p-5 sm:grid-cols-[auto_1fr] sm:items-center">
      <div class="space-y-1">
        <p class="text-sm text-muted">
          {{ t("attendance.reports.rate") }}
        </p>

        <p class="text-3xl font-semibold tracking-tight text-highlighted tabular-nums">
          {{ formatRate(summary.totals.rate) }}
        </p>

        <p class="text-sm text-muted">
          {{ t("attendance.learner.counted", { count: summary.totals.counted }, summary.totals.counted) }}
        </p>
      </div>

      <dl class="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div
          v-for="stat in stats"
          :key="stat.key"
          class="space-y-1"
        >
          <dt class="flex items-center gap-1.5 text-sm text-muted">
            <UIcon
              :name="stat.icon"
              class="size-4"
              :class="[stat.text]"
            />
            {{ t(`attendance.learner.${stat.key}`) }}
          </dt>

          <dd class="text-xl font-semibold text-highlighted tabular-nums">
            {{ stat.value }}
          </dd>
        </div>
      </dl>
    </div>

    <section class="space-y-3">
      <h3 class="font-semibold tracking-tight text-highlighted">
        {{ t("attendance.learner.recent") }}
      </h3>

      <p
        v-if="summary.recent.length === 0"
        class="text-sm text-muted"
      >
        {{ summary.totals.counted === 0 ? t("attendance.learner.noRegisters") : t("attendance.learner.noAbsences") }}
      </p>

      <ul
        v-else
        class="surface divide-y divide-default rounded-xl"
      >
        <li
          v-for="(entry, index) in summary.recent"
          :key="index"
          class="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
        >
          <div class="flex items-center gap-3">
            <UIcon
              :name="attendanceStatusUi[entry.status].icon"
              class="size-5 shrink-0"
              :class="[attendanceStatusUi[entry.status].text]"
            />

            <div>
              <p class="font-medium text-highlighted">
                {{ t(`attendance.statuses.${entry.status}`) }}
                <span
                  v-if="entry.reason"
                  class="font-normal text-muted"
                >· {{ t(`attendance.reasons.${entry.reason}`) }}</span>

                <span
                  v-if="entry.minutes_late"
                  class="font-normal text-muted"
                >· {{ t("attendance.learner.minutes", { count: entry.minutes_late }) }}</span>
              </p>

              <p
                v-if="entry.note"
                class="text-sm text-muted"
              >
                {{ entry.note }}
              </p>
            </div>
          </div>

          <p class="text-sm text-muted">
            {{ formatDay(entry.date, locale) }}
            <template v-if="entry.session !== 'daily'">
              · {{ t(`attendance.sessions.${entry.session}`) }}
            </template>
            · {{ entry.class_name }}
          </p>
        </li>
      </ul>
    </section>
  </div>
</template>
