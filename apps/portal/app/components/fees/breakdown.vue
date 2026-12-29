<script lang="ts" setup>
import type { BillingBreakdownItem, BillingBreakdownResponse, BillingPart, Institution } from "@athena/contracts";
import type { TableColumn } from "@nuxt/ui";

/** The invoices or payments behind one part of a chart. Together they make its value. */
const { institution, part, title } = defineProps<{
  institution: Institution;
  part: BillingPart;
  title: string;
}>();
const open = defineModel<boolean>("open", { default: false });

const { t, locale } = useI18n();
const localePath = useLocalePath();
const money = useMoney(() => institution.currency);

const PAGE_SIZE = 20;
const page = ref<number>(1);
watch(() => [part.kind, part.value], () => {
  page.value = 1;
});

const { data, status, error, refresh } = useCachedFetch<BillingBreakdownResponse>("/api/fees/breakdown", {
  key: () => `fees-breakdown-${institution.id}-${part.kind}-${part.value}-${page.value}`,
  query: {
    institution_id: institution.id,
    kind: computed(() => part.kind),
    value: computed(() => part.value),
    page,
    page_size: PAGE_SIZE,
  },
  keepWithin: () => `${part.kind}-${part.value}`,
});
const rows = computed<BillingBreakdownItem[]>(() => data.value?.data ?? []);
const total = computed<number>(() => data.value?.meta.total ?? 0);
const loading = computed<boolean>(() => status.value === "pending" || status.value === "idle");
const isPayment = computed<boolean>(() => part.kind === "method" || part.kind === "collected_month");

const columns = computed<TableColumn<BillingBreakdownItem>[]>(() => [
  {
    id: "learner",
    header: t("fees.learner"),
  },
  {
    id: "entry",
    header: isPayment.value
      ? t("fees.breakdown.payment")
      : t("fees.invoice.one"),
  },
  {
    id: "amount",
    header: t("fees.amount"),
    meta: {
      class: { th: "text-end", td: "text-end" },
    },
  },
]);

function openAccount(_event: Event, row: { original: BillingBreakdownItem }) {
  void navigateTo(localePath(`/fees/accounts/${row.original.learner.id}`));
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="title"
    :description="isPayment ? t('fees.breakdown.payments') : t('fees.breakdown.invoices')"
    :ui="{ content: 'sm:max-w-3xl' }"
  >
    <template #body>
      <SettingsSkeleton
        v-if="loading && !data"
        :rows="6"
      />

      <AppLoadError
        v-else-if="error"
        :title="t('fees.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <div
        v-else-if="data"
        class="space-y-5"
      >
        <dl class="grid grid-cols-2 gap-4">
          <div class="space-y-1">
            <dt class="text-sm text-muted">
              {{ t("fees.breakdown.total") }}
            </dt>

            <dd class="text-xl font-semibold tabular-nums text-highlighted">
              {{ money(data.meta.total_minor) }}
            </dd>
          </div>

          <div class="space-y-1">
            <dt class="text-sm text-muted">
              {{ isPayment ? t("fees.tabs.payments") : t("fees.tabs.invoices") }}
            </dt>

            <dd class="text-xl font-semibold tabular-nums text-highlighted">
              {{ total }}
            </dd>
          </div>
        </dl>

        <AppDataTable
          v-model:page="page"
          :data="rows"
          :columns="columns"
          :loading="loading"
          :total="total"
          :page-size="PAGE_SIZE"
          :get-row-id="(item: BillingBreakdownItem) => item.id"
          @select="openAccount"
        >
          <template #learner-cell="{ row }">
            <span class="block truncate font-medium text-highlighted">{{ row.original.learner.name }}</span>

            <span class="block truncate text-xs text-muted">
              {{ [row.original.learner.admission_number, row.original.learner.class_name].filter(Boolean).join(" · ") }}
            </span>
          </template>

          <template #entry-cell="{ row }">
            <span class="block truncate text-default">{{ row.original.title ?? row.original.number }}</span>

            <span class="block truncate text-xs text-muted tabular-nums">
              {{ row.original.source === "payment"
                ? t("fees.breakdown.received", { date: formatDay(row.original.date, locale) })
                : t("fees.breakdown.due", { date: formatDay(row.original.date, locale) }) }}
            </span>
          </template>

          <template #amount-cell="{ row }">
            <span class="font-medium tabular-nums text-highlighted">{{ money(row.original.amount_minor) }}</span>
          </template>
        </AppDataTable>
      </div>
    </template>
  </USlideover>
</template>
