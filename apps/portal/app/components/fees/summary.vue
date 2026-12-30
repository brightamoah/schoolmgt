<script lang="ts" setup>
import type { BillingSummary } from "@athena/contracts";
import type { ShareItem } from "~/components/chart/share.vue";

const { summary, charts = true } = defineProps<{
  summary: BillingSummary;
  /** False shows only the figures. */
  charts?: boolean;
}>();

const { t, locale } = useI18n();
const money = useMoney(() => summary.currency);

const stats = computed(() => [
  {
    key: "billed",
    icon: "i-lucide-file-text",
    color: "text-primary",
    value: money(summary.billed_minor),
  },
  {
    key: "collected",
    icon: "i-lucide-banknote",
    color: "text-success",
    value: money(summary.collected_minor),
  },
  {
    key: "owed",
    icon: "i-lucide-hourglass",
    color: "text-warning",
    value: money(summary.owed_minor),
  },
  {
    key: "overdue",
    icon: "i-lucide-circle-alert",
    color: "text-error",
    value: money(summary.overdue_minor),
  },
]);

const months = computed(() => {
  const format = new Intl.DateTimeFormat(locale.value, { month: "short", timeZone: "UTC" });
  return summary.by_month.map(row => ({
    month: format.format(new Date(`${row.month}-01T00:00:00Z`)),
    amount: fromMinorUnits(row.amount_minor, summary.currency),
  }));
});
const methods = computed<ShareItem[]>(() => summary.by_method.map(row => ({
  key: row.method,
  label: t(`fees.methods.${row.method}`),
  value: fromMinorUnits(row.amount_minor, summary.currency),
})));
const exact = (value: number) => money(toMinorUnits(value, summary.currency));
const axis = (value: number) => formatMoneyCompact(value, summary.currency, locale.value);
</script>

<template>
  <div class="space-y-4">
    <dl class="surface grid grid-cols-1 overflow-hidden rounded-xl max-sm:divide-y max-sm:divide-default sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-default">
      <div
        v-for="stat in stats"
        :key="stat.key"
        class="min-w-0 max-sm:flex max-sm:flex-wrap max-sm:items-baseline max-sm:justify-between max-sm:gap-x-3 max-sm:px-5 max-sm:py-3 sm:space-y-1 sm:p-5"
      >
        <dt class="flex items-center gap-2 text-sm text-muted">
          <UIcon
            :name="stat.icon"
            class="size-4"
            :class="[stat.color]"
          />
          {{ t(`fees.stats.${stat.key}`) }}
        </dt>

        <dd class="text-lg font-semibold tracking-tight text-highlighted tabular-nums sm:text-2xl">
          {{ stat.value }}
        </dd>

        <dd
          v-if="stat.key === 'owed'"
          class="text-xs text-muted max-sm:w-full"
        >
          {{ t("fees.stats.learnersOwing", { count: summary.learners_owing }) }}
        </dd>
      </div>
    </dl>

    <div
      v-if="charts && summary.collected_minor > 0"
      class="grid grid-cols-1 gap-4 lg:grid-cols-12"
    >
      <article class="surface flex min-w-0 flex-col gap-4 p-5 lg:col-span-8">
        <h3 class="font-semibold text-highlighted">
          {{ t("fees.overview.byMonth") }}
        </h3>

        <ChartFill
          v-slot="{ height }"
          :min="240"
        >
          <UChart
            type="bar"
            :data="months"
            index="month"
            :categories="[{ key: 'amount', label: t('fees.stats.collected'), color: 'primary' }]"
            :format="axis"
            :height="height"
            :legend="false"
            :aria-label="t('fees.overview.byMonth')"
          />
        </ChartFill>
      </article>

      <article class="surface flex min-w-0 flex-col gap-4 p-5 lg:col-span-4">
        <h3 class="font-semibold text-highlighted">
          {{ t("fees.overview.byMethod") }}
        </h3>

        <ChartShare
          :items="methods"
          :format="exact"
          :total="axis(fromMinorUnits(summary.collected_minor, summary.currency))"
          :total-label="t('fees.stats.collected')"
          :label="t('fees.overview.byMethod')"
        />
      </article>
    </div>
  </div>
</template>
