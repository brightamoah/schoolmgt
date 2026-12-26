<script lang="ts" setup>
import type { Institution, Invoice, InvoiceFilter, InvoiceListResponse } from "@athena/contracts";
import type { SelectMenuItem, TableColumn } from "@nuxt/ui";
import { invoiceFilterSchema } from "@athena/contracts";

const { institution } = defineProps<{ institution: Institution }>();

const { t, locale } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const { can } = usePermissions();

const PAGE_SIZE = 25;
const search = ref<string>("");
const page = ref<number>(1);
const formOpen = ref<boolean>(false);
const initial = invoiceFilterSchema.safeParse(route.query.state);
const filter = ref<InvoiceFilter>(initial.success
  ? initial.data
  : "all");

const term = useDebounced(search);
watch([term, filter], () => {
  page.value = 1;
});

const { data, status, error, refresh } = useFetch<InvoiceListResponse>("/api/fees/invoices", {
  method: "GET",
  key: () => `fees-invoices-${institution.id}-${filter.value}-${term.value.trim()}-${page.value}`,
  query: {
    institution_id: institution.id,
    state: filter,
    search: computed(() => term.value.trim() || undefined),
    page,
    page_size: PAGE_SIZE,
  },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const rows = computed<Invoice[]>(() => data.value?.data ?? []);
const total = computed<number>(() => data.value?.meta.total ?? 0);
const loading = computed<boolean>(() =>
  (status.value === "pending" || status.value === "idle") && !data.value);

/** Exports what the filter and the search show, not only this page. */
const exportLink = computed(() => localePath({
  path: "/invoices",
  query: {
    school: institution.id,
    state: filter.value,
    search: term.value.trim() || undefined,
  },
}));

const filterItems = computed<SelectMenuItem[]>(() =>
  invoiceFilterSchema.options.map(value => ({
    label: t(`fees.invoice.filters.${value}`),
    value,
  })));
const columns = computed<TableColumn<Invoice>[]>(() => [
  {
    id: "learner",
    header: t("fees.learner"),
  },
  {
    id: "invoice",
    header: t("fees.invoice.one"),
  },
  {
    id: "due",
    header: t("fees.due"),
  },
  {
    id: "total",
    header: t("fees.total"),
  },
  {
    id: "balance",
    header: t("fees.balance"),
  },
  {
    id: "state",
    header: t("common.status"),
  },
]);
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex w-full flex-wrap gap-2 sm:w-auto">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          :placeholder="t('fees.invoice.search')"
          :aria-label="t('fees.invoice.search')"
          class="w-full sm:w-72"
        />

        <USelectMenu
          v-model="filter"
          :items="filterItems"
          value-key="value"
          :aria-label="t('common.status')"
          class="w-44"
        />
      </div>

      <div class="flex flex-wrap gap-2">
        <UButton
          :label="t('fees.export.action')"
          :to="exportLink"
          target="_blank"
          icon="i-lucide-file-down"
          color="neutral"
          variant="outline"
          :disabled="total === 0"
        />

        <UButton
          v-if="can('finance.manage')"
          :label="t('fees.invoice.create')"
          icon="i-lucide-plus"
          @click="formOpen = true"
        />
      </div>
    </div>

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="4"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('fees.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppDataTable
        v-else
        key="table"
        v-model:page="page"
        :data="rows"
        :columns="columns"
        :loading="status === 'pending'"
        :total="total"
        :page-size="PAGE_SIZE"
      >
        <template #empty>
          <UEmpty
            variant="naked"
            :title="t('fees.invoice.empty')"
          />
        </template>

        <template #learner-cell="{ row }">
          <ULink
            :to="localePath(`/fees/accounts/${row.original.learner.id}`)"
            class="block font-medium text-highlighted"
          >
            {{ row.original.learner.name }}
          </ULink>

          <span class="text-muted">
            {{ [row.original.learner.admission_number, row.original.learner.class_name].filter(Boolean).join(" · ") }}
          </span>
        </template>

        <template #invoice-cell="{ row }">
          <span class="block text-default">{{ row.original.title }}</span>

          <span class="text-muted tabular-nums">{{ row.original.invoice_number }}</span>
        </template>

        <template #due-cell="{ row }">
          {{ formatDay(row.original.due_on, locale) }}
        </template>

        <template #total-cell="{ row }">
          <span class="tabular-nums">{{ formatMoney(row.original.total_minor, row.original.currency, locale) }}</span>
        </template>

        <template #balance-cell="{ row }">
          <span class="font-medium tabular-nums text-highlighted">
            {{ formatMoney(row.original.balance_minor, row.original.currency, locale) }}
          </span>
        </template>

        <template #state-cell="{ row }">
          <UBadge
            :label="t(`fees.states.${row.original.state}`)"
            :color="invoiceStateColor[row.original.state]"
            variant="subtle"
          />
        </template>
      </AppDataTable>
    </div>

    <FeesInvoiceForm
      v-model:open="formOpen"
      :institution="institution"
      @saved="refresh()"
    />
  </div>
</template>
