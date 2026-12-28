<script lang="ts" setup>
import type { BillingOverview } from "@athena/contracts";

/** The fees overview in charts. Each one shows as soon as it has something to show, before any payment too. */
const { overview } = defineProps<{ overview: BillingOverview }>();

const { t, locale } = useI18n();
const localePath = useLocalePath();
const { can } = usePermissions();
const terms = useAcademicTerms();

const currency = computed<string>(() => overview.summary.currency);
const amount = (minor: number): number => fromMinorUnits(minor, currency.value);
const axis = (value: number): string => formatMoneyCompact(value, currency.value, locale.value);
const whole = (value: number): string => new Intl.NumberFormat(locale.value).format(value);

const months = computed(() => {
  const format = new Intl.DateTimeFormat(locale.value, { month: "short", timeZone: "UTC" });
  return overview.billed_by_month.map((row, index) => ({
    month: format.format(new Date(`${row.month}-01T00:00:00Z`)),
    billed: amount(row.amount_minor),
    collected: amount(overview.summary.by_month[index]?.amount_minor ?? 0),
  }));
});
const hasMonths = computed<boolean>(() => months.value.some(row => row.billed > 0 || row.collected > 0));

const levels = computed(() => overview.by_level.map(row => ({
  level: row.level ?? t("learners.notPlaced"),
  paid: amount(row.paid_minor),
  owed: amount(row.owed_minor),
})));

/** A ring stays readable with a few slices; the smallest kinds are added together. */
const MAX_SLICES = 5;
const categories = computed(() => {
  const rows = overview.by_category.map(row => ({
    label: t(`fees.categories.${row.category}`),
    amount: amount(row.amount_minor),
  }));
  if (rows.length <= MAX_SLICES + 1) return rows;
  const rest = rows.slice(MAX_SLICES).reduce((sum, row) => sum + row.amount, 0);
  return [
    ...rows.slice(0, MAX_SLICES),
    {
      label: t("fees.overview.otherKinds"),
      amount: rest,
    },
  ];
});

const stateColors = { paid: "success", part_paid: "warning", unpaid: "error" } as const;
const states = computed(() => (["paid", "part_paid", "unpaid"] as const).map(state => ({
  state,
  label: t(`fees.states.${state}`),
  count: overview.by_state.find(row => row.state === state)?.count ?? 0,
})));
const invoiceCount = computed<number>(() => states.value.reduce((sum, row) => sum + row.count, 0));

const ages = computed(() => overview.by_age.map(row => ({
  age: t(`fees.overview.ages.${row.age}`),
  amount: amount(row.amount_minor),
})));

const methods = computed(() => overview.summary.by_method.map(row => ({
  label: t(`fees.methods.${row.method}`),
  amount: amount(row.amount_minor),
})));
</script>

<template>
  <div class="grid gap-4 lg:grid-cols-12">
    <article class="surface space-y-4 p-5 lg:col-span-8">
      <h3 class="font-semibold text-highlighted">
        {{ t("fees.overview.billedAndReceived") }}
      </h3>

      <UChart
        v-if="hasMonths"
        type="bar"
        :data="months"
        index="month"
        :categories="[
          { key: 'billed', label: t('fees.stats.billed'), color: 'info' },
          { key: 'collected', label: t('fees.stats.collected'), color: 'success' },
        ]"
        :format="axis"
        :height="250"
        :aria-label="t('fees.overview.billedAndReceived')"
      />

      <AppEmpty
        v-else
        size="sm"
        icon="i-lucide-chart-column"
        :title="t('fees.overview.noMonths.title')"
        :description="t('fees.overview.noMonths.description')"
        class="min-h-60 justify-center py-8"
      />
    </article>

    <article class="surface space-y-4 p-5 lg:col-span-4">
      <h3 class="font-semibold text-highlighted">
        {{ t("fees.overview.byState") }}
      </h3>

      <UChart
        type="donut"
        :data="states"
        index="label"
        :categories="[{ key: 'count', label: t('fees.tabs.invoices') }]"
        :colors="states.map(row => stateColors[row.state])"
        :format="whole"
        :height="230"
        :thickness="20"
        :aria-label="t('fees.overview.byState')"
      >
        <template #center>
          <span class="text-2xl font-semibold tabular-nums text-highlighted">{{ whole(invoiceCount) }}</span>

          <span class="text-xs text-muted">{{ t("fees.tabs.invoices") }}</span>
        </template>
      </UChart>
    </article>

    <article class="surface space-y-4 p-5 lg:col-span-8">
      <h3 class="font-semibold text-highlighted">
        {{ t("fees.overview.byLevel", { level: terms.level.toLowerCase() }) }}
      </h3>

      <UChart
        type="bar"
        stacked
        :data="levels"
        index="level"
        :categories="[
          { key: 'paid', label: t('fees.states.paid'), color: 'success' },
          { key: 'owed', label: t('fees.stats.owed'), color: 'warning' },
        ]"
        :format="axis"
        :height="250"
        :aria-label="t('fees.overview.byLevel', { level: terms.level.toLowerCase() })"
      />
    </article>

    <article class="surface space-y-4 p-5 lg:col-span-4">
      <h3 class="font-semibold text-highlighted">
        {{ t("fees.overview.byCategory") }}
      </h3>

      <UChart
        v-if="categories.length > 0"
        type="donut"
        :data="categories"
        index="label"
        :categories="[{ key: 'amount', label: t('fees.stats.billed') }]"
        :format="axis"
        :height="230"
        :thickness="20"
        :aria-label="t('fees.overview.byCategory')"
      />
    </article>

    <article class="surface space-y-4 p-5 lg:col-span-6">
      <h3 class="font-semibold text-highlighted">
        {{ t("fees.overview.byAge") }}
      </h3>

      <UChart
        v-if="overview.summary.owed_minor > 0"
        type="bar"
        :data="ages"
        index="age"
        :categories="[{ key: 'amount', label: t('fees.stats.owed'), color: 'warning' }]"
        :format="axis"
        :height="220"
        :legend="false"
        :aria-label="t('fees.overview.byAge')"
      />

      <AppEmpty
        v-else
        size="sm"
        icon="i-lucide-circle-check"
        :title="t('fees.overview.nothingOwed.title')"
        :description="t('fees.overview.nothingOwed.description')"
        class="min-h-52 justify-center py-8"
      />
    </article>

    <article class="surface space-y-4 p-5 lg:col-span-6">
      <h3 class="font-semibold text-highlighted">
        {{ t("fees.overview.byMethod") }}
      </h3>

      <UChart
        v-if="methods.length > 0"
        type="donut"
        :data="methods"
        index="label"
        :categories="[{ key: 'amount', label: t('fees.stats.collected') }]"
        :format="axis"
        :height="220"
        :thickness="20"
        :aria-label="t('fees.overview.byMethod')"
      />

      <AppEmpty
        v-else
        size="sm"
        icon="i-lucide-banknote"
        :title="t('fees.payment.empty')"
        :description="t('fees.overview.noPayments')"
        :actions="can('finance.collect')
          ? [{
            label: t('fees.tabs.payments'),
            icon: 'i-lucide-arrow-right',
            to: localePath('/fees/payments'),
            color: 'neutral',
            variant: 'outline',
          }]
          : []"
        class="min-h-52 justify-center py-8"
      />
    </article>
  </div>
</template>
