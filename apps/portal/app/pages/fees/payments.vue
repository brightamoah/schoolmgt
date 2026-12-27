<script lang="ts" setup>
import type { Institution, Payment, PaymentListResponse, PaymentMethod } from "@athena/contracts";
import type { SelectMenuItem, TableColumn } from "@nuxt/ui";
import { paymentMethodSchema } from "@athena/contracts";

const { institution } = defineProps<{ institution: Institution }>();

const { t, locale } = useI18n();
const localePath = useLocalePath();
const { can } = usePermissions();

const PAGE_SIZE = 25;
const search = ref<string>("");
const page = ref<number>(1);
const formOpen = ref<boolean>(false);
const ANY = "any";
const filter = ref<PaymentMethod | typeof ANY>(ANY);
const from = ref<string>("");
const to = ref<string>("");

const term = useDebounced(search);
watch([term, filter, from, to], () => {
  page.value = 1;
});

const { data, status, error, refresh } = useFetch<PaymentListResponse>("/api/fees/payments", {
  method: "GET",
  key: () => `fees-payments-${institution.id}-${filter.value}-${from.value}-${to.value}-${term.value.trim()}-${page.value}`,
  query: {
    institution_id: institution.id,
    method: computed(() => filter.value === ANY
      ? undefined
      : filter.value),
    from: computed(() => from.value || undefined),
    to: computed(() => to.value || undefined),
    search: computed(() => term.value.trim() || undefined),
    page,
    page_size: PAGE_SIZE,
  },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const rows = computed<Payment[]>(() => data.value?.data ?? []);
const total = computed<number>(() => data.value?.meta.total ?? 0);
const loading = computed<boolean>(() =>
  (status.value === "pending" || status.value === "idle") && !data.value);

const filterItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("fees.payment.anyMethod"),
    value: ANY,
  },
  ...paymentMethodSchema.options.map(value => ({
    label: t(`fees.methods.${value}`),
    value,
  })),
]);
const selection = ref<Record<string, boolean>>({});
const selectedIds = computed<string[]>(() => Object.keys(selection.value).filter(id => selection.value[id]));
/** What fits in one address. */
const MAX_PRINT = 100;
const receiptsLink = computed(() => localePath({
  path: "/receipts",
  query: {
    school: institution.id,
    ids: selectedIds.value.join(","),
  },
}));
function openReceipt(_event: Event, row: { original: Payment }) {
  void navigateTo(receiptLink(row.original));
}

const columns = computed<TableColumn<Payment>[]>(() => [
  createSelectColumn<Payment>({
    all: t("common.table.selectAll"),
    one: item => t("common.table.selectOne", { name: item.receipt_number }),
  }),
  {
    id: "learner",
    header: t("fees.learner"),
  },
  {
    id: "receipt",
    header: t("fees.payment.receipt"),
  },
  {
    id: "date",
    header: t("fees.payment.receivedOn"),
  },
  {
    id: "method",
    header: t("fees.payment.method"),
  },
  {
    id: "amount",
    header: t("fees.amount"),
  },
]);

function receiptLink(payment: Payment) {
  return localePath({
    path: "/fees/receipt",
    query: { learner: payment.learner.id, payment: payment.id },
  });
}

async function onPaid(payment: Payment) {
  await refresh();
  await navigateTo(receiptLink(payment));
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex w-full flex-wrap gap-2 sm:w-auto">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          :placeholder="t('fees.payment.search')"
          :aria-label="t('fees.payment.search')"
          class="w-full sm:w-72"
        />

        <USelectMenu
          v-model="filter"
          :items="filterItems"
          value-key="value"
          :aria-label="t('fees.payment.method')"
          class="w-full sm:w-44"
        />

        <FormDatePicker
          v-model="from"
          :max="to || undefined"
          clearable
          :aria-label="t('fees.payment.from')"
          class="min-w-36 flex-1 sm:w-40 sm:flex-none"
        />

        <FormDatePicker
          v-model="to"
          :min="from || undefined"
          clearable
          :aria-label="t('fees.payment.to')"
          class="min-w-36 flex-1 sm:w-40 sm:flex-none"
        />
      </div>

      <UButton
        v-if="can('finance.collect')"
        :label="t('fees.payment.record')"
        icon="i-lucide-banknote"
        @click="formOpen = true"
      />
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
        v-model:row-selection="selection"
        :data="rows"
        :columns="columns"
        :loading="status === 'pending'"
        :total="total"
        :page-size="PAGE_SIZE"
        :get-row-id="(item: Payment) => item.id"
        @select="openReceipt"
      >
        <template #empty>
          <UEmpty
            variant="naked"
            :title="t('fees.payment.empty')"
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

        <template #receipt-cell="{ row }">
          <ULink
            :to="receiptLink(row.original)"
            class="tabular-nums text-primary"
          >
            {{ row.original.receipt_number }}
          </ULink>

          <UBadge
            v-if="row.original.status === 'reversed'"
            :label="t('fees.payment.reversed')"
            color="error"
            variant="subtle"
            size="sm"
            class="ms-2"
          />
        </template>

        <template #date-cell="{ row }">
          {{ formatDay(row.original.received_on, locale) }}
        </template>

        <template #method-cell="{ row }">
          <span class="block text-default">{{ t(`fees.methods.${row.original.method}`) }}</span>

          <span class="text-muted">{{ row.original.reference }}</span>
        </template>

        <template #amount-cell="{ row }">
          <span
            class="font-medium tabular-nums"
            :class="row.original.status === 'reversed' ? 'text-dimmed line-through' : 'text-highlighted'"
          >
            {{ formatMoney(row.original.amount_minor, row.original.currency, locale) }}
          </span>
        </template>
      </AppDataTable>
    </div>

    <AppSelectionBar
      :count="selectedIds.length"
      @clear="selection = {}"
    >
      <UButton
        :to="selectedIds.length > MAX_PRINT ? undefined : receiptsLink"
        target="_blank"
        :label="t('fees.receipt.printMany')"
        icon="i-lucide-printer"
        size="sm"
        :disabled="selectedIds.length > MAX_PRINT"
      />
    </AppSelectionBar>

    <FeesPaymentForm
      v-model:open="formOpen"
      :institution="institution"
      @saved="onPaid"
    />
  </div>
</template>
