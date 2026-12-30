<script lang="ts" setup>
import type { BillingOverview, BillingPart, Institution } from "@athena/contracts";
import type { ShareItem } from "~/components/chart/share.vue";

/** The fees overview in charts. Each one shows as soon as it has something to show, before any payment too. */
const { overview, institution } = defineProps<{
  overview: BillingOverview;
  institution: Institution;
}>();

const { t, locale } = useI18n();
const localePath = useLocalePath();
const { can } = usePermissions();
const terms = useAcademicTerms();

const currency = computed<string>(() => overview.summary.currency);
const amount = (minor: number): number => fromMinorUnits(minor, currency.value);
const axis = (value: number): string => formatMoneyCompact(value, currency.value, locale.value);
const exact = (value: number): string => formatMoney(toMinorUnits(value, currency.value), currency.value, locale.value);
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

/** A pie stays readable with a few slices; the smallest kinds are added together. */
const MAX_SLICES = 5;
const categories = computed<ShareItem[]>(() => {
  const rows = overview.by_category.map(row => ({
    key: row.category as string,
    label: t(`fees.categories.${row.category}`),
    value: amount(row.amount_minor),
  }));
  if (rows.length <= MAX_SLICES + 1) return rows;
  const rest = rows.slice(MAX_SLICES);
  return [
    ...rows.slice(0, MAX_SLICES),
    {
      key: rest.map(row => row.key).join(","),
      label: t("fees.overview.otherKinds"),
      value: rest.reduce((sum, row) => sum + row.value, 0),
    },
  ];
});

const stateColors = { paid: "success", part_paid: "warning", unpaid: "error" } as const;
const states = computed<ShareItem[]>(() => (["paid", "part_paid", "unpaid"] as const).map(state => ({
  key: state,
  label: t(`fees.states.${state}`),
  value: overview.by_state.find(row => row.state === state)?.count ?? 0,
  color: stateColors[state],
})).filter(row => row.value > 0));
const invoiceCount = computed<number>(() => states.value.reduce((sum, row) => sum + row.value, 0));

const ages = computed(() => overview.by_age.map(row => ({
  age: t(`fees.overview.ages.${row.age}`),
  amount: amount(row.amount_minor),
})));

const methods = computed<ShareItem[]>(() => overview.summary.by_method.map(row => ({
  key: row.method,
  label: t(`fees.methods.${row.method}`),
  value: amount(row.amount_minor),
})));

// ── What is behind a part of a chart ──
const part = ref<BillingPart | null>(null);
const partTitle = ref<string>("");
const partOpen = ref<boolean>(false);
function openPart(next: BillingPart, ...title: string[]) {
  part.value = next;
  partTitle.value = title.join(" · ");
  partOpen.value = true;
}
function openShare(kind: "state" | "category" | "method", items: ShareItem[], key: string) {
  openPart({ kind, value: key } as BillingPart, items.find(item => item.key === key)?.label ?? "");
}

type BarPoint = { datum: unknown } | null;
/** The bar someone chose: which group along the axis, and which series. */
function chosenBar(point: BarPoint, labels: string[]) {
  const datum = point?.datum as { x?: unknown; category?: unknown; value?: unknown } | undefined;
  const index = labels.indexOf(String(datum?.x));
  return index === -1 || !datum?.value
    ? null
    : {
        index,
        series: String(datum.category),
        label: labels[index]!,
      };
}
function openMonth(point: BarPoint) {
  const bar = chosenBar(point, months.value.map(row => row.month));
  if (!bar) return;
  const billed = bar.series === "billed";
  openPart(
    {
      kind: billed
        ? "billed_month"
        : "collected_month",
      value: overview.billed_by_month[bar.index]!.month,
    },
    bar.label,
    t(billed
      ? "fees.stats.billed"
      : "fees.stats.collected"),
  );
}
function openLevel(point: BarPoint) {
  const bar = chosenBar(point, levels.value.map(row => row.level));
  if (!bar) return;
  const paid = bar.series === "paid";
  openPart(
    {
      kind: paid
        ? "level_paid"
        : "level_owed",
      value: overview.by_level[bar.index]!.level_id ?? "none",
    },
    bar.label,
    t(paid
      ? "fees.states.paid"
      : "fees.stats.owed"),
  );
}
function openAge(point: BarPoint) {
  const bar = chosenBar(point, ages.value.map(row => row.age));
  if (bar) openPart({ kind: "age", value: overview.by_age[bar.index]!.age }, bar.label);
}
</script>

<template>
  <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
    <article class="surface flex min-w-0 flex-col gap-4 p-5 lg:col-span-8">
      <h3 class="font-semibold text-highlighted">
        {{ t("fees.overview.billedAndReceived") }}
      </h3>

      <ChartFill
        v-if="hasMonths"
        v-slot="{ height }"
        :min="250"
      >
        <UChart
          type="bar"
          class="cursor-pointer"
          :data="months"
          index="month"
          :categories="[
            { key: 'billed', label: t('fees.stats.billed'), color: 'info' },
            { key: 'collected', label: t('fees.stats.collected'), color: 'success' },
          ]"
          :format="axis"
          :height="height"
          :aria-label="t('fees.overview.billedAndReceived')"
          @select="openMonth"
        />
      </ChartFill>

      <AppEmpty
        v-else
        size="sm"
        icon="i-lucide-chart-column"
        :title="t('fees.overview.noMonths.title')"
        :description="t('fees.overview.noMonths.description')"
        class="min-h-60 justify-center py-8"
      />
    </article>

    <article class="surface flex min-w-0 flex-col gap-4 p-5 lg:col-span-4">
      <h3 class="font-semibold text-highlighted">
        {{ t("fees.overview.byState") }}
      </h3>

      <ChartShare
        :items="states"
        :format="whole"
        :total="whole(invoiceCount)"
        :total-label="t('fees.tabs.invoices')"
        :label="t('fees.overview.byState')"
        selectable
        @select="openShare('state', states, $event)"
      />
    </article>

    <article class="surface flex min-w-0 flex-col gap-4 p-5 lg:col-span-8">
      <h3 class="font-semibold text-highlighted">
        {{ t("fees.overview.byLevel", { level: terms.level.toLowerCase() }) }}
      </h3>

      <ChartFill
        v-slot="{ height }"
        :min="250"
      >
        <UChart
          type="bar"
          stacked
          class="cursor-pointer"
          :data="levels"
          index="level"
          :categories="[
            { key: 'paid', label: t('fees.states.paid'), color: 'success' },
            { key: 'owed', label: t('fees.stats.owed'), color: 'warning' },
          ]"
          :format="axis"
          :height="height"
          :aria-label="t('fees.overview.byLevel', { level: terms.level.toLowerCase() })"
          @select="openLevel"
        />
      </ChartFill>
    </article>

    <article class="surface flex min-w-0 flex-col gap-4 p-5 lg:col-span-4">
      <h3 class="font-semibold text-highlighted">
        {{ t("fees.overview.byCategory") }}
      </h3>

      <ChartShare
        v-if="categories.length > 0"
        variant="pie"
        :items="categories"
        :format="exact"
        :label="t('fees.overview.byCategory')"
        selectable
        @select="openShare('category', categories, $event)"
      />
    </article>

    <article class="surface flex min-w-0 flex-col gap-4 p-5 lg:col-span-6">
      <h3 class="font-semibold text-highlighted">
        {{ t("fees.overview.byAge") }}
      </h3>

      <ChartFill
        v-if="overview.summary.owed_minor > 0"
        v-slot="{ height }"
        :min="220"
      >
        <UChart
          type="bar"
          class="cursor-pointer"
          :data="ages"
          index="age"
          :categories="[{ key: 'amount', label: t('fees.stats.owed'), color: 'warning' }]"
          :format="axis"
          :height="height"
          :legend="false"
          :aria-label="t('fees.overview.byAge')"
          @select="openAge"
        />
      </ChartFill>

      <AppEmpty
        v-else
        size="sm"
        icon="i-lucide-circle-check"
        :title="t('fees.overview.nothingOwed.title')"
        :description="t('fees.overview.nothingOwed.description')"
        class="min-h-52 justify-center py-8"
      />
    </article>

    <article class="surface flex min-w-0 flex-col gap-4 p-5 lg:col-span-6">
      <h3 class="font-semibold text-highlighted">
        {{ t("fees.overview.byMethod") }}
      </h3>

      <ChartShare
        v-if="methods.length > 0"
        :items="methods"
        :format="exact"
        :total="axis(amount(overview.summary.collected_minor))"
        :total-label="t('fees.stats.collected')"
        :label="t('fees.overview.byMethod')"
        selectable
        @select="openShare('method', methods, $event)"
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

    <FeesBreakdown
      v-if="part"
      v-model:open="partOpen"
      :institution="institution"
      :part="part"
      :title="partTitle"
    />
  </div>
</template>
