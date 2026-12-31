<script lang="ts" setup>
import type { Institution, Payment, PaymentListResponse, PaymentMethod, ReceiptSelection } from "@athena/contracts";
import type { SelectMenuItem, TableColumn } from "@nuxt/ui";
import { MAX_EMAIL_DOCUMENTS, paymentMethodSchema } from "@athena/contracts";
import { temporaryReference } from "~/lib/device/paymentChange";

const { institution } = defineProps<{ institution: Institution }>();

const { t, locale } = useI18n();
const localePath = useLocalePath();
const { can } = usePermissions();
const { online, newPayments } = useOffline();

const formOpen = ref<boolean>(false);
const ANY = "any";
const filter = ref<PaymentMethod | typeof ANY>(ANY);
const from = ref<string>("");
const to = ref<string>("");

const {
  rows,
  total,
  error,
  refresh,
  loading,
  updating,
  search,
  term,
  page,
  sorting,
  header,
} = usePagedList<PaymentListResponse>("/api/fees/payments", {
  name: "fees-payments",
  filters: () => ({
    institution_id: institution.id,
    method: filter.value === ANY
      ? undefined
      : filter.value,
    from: from.value || undefined,
    to: to.value || undefined,
  }),
  searchIn: payment => [
    payment.learner.name,
    payment.learner.admission_number,
    payment.receipt_number,
    payment.reference,
  ],
  id: payment => payment.id,
});

/** Received here and not at the school yet. */
const unsent = computed(() => newPayments.value
  .filter(({ payload }) => payload.body.institution_id === institution.id)
  .map(({ id, state, payload: { payment } }) => ({
    id,
    state,
    title: payment.learner.name,
    description: [
      payment.receipt_number || t("fees.receipt.temporary", {
        reference: temporaryReference(payment.id),
      }),
      formatDay(payment.received_on, locale.value),
      t(`fees.methods.${payment.method}`),
    ].join(" · "),
    value: formatMoney(payment.amount_minor, payment.currency, locale.value),
    to: receiptLink(payment),
  })));
watch(newPayments, (now, before) => {
  // The school has them now, so they belong in the list.
  if (now.length < before.length) void refresh();
});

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
const emailOpen = ref<boolean>(false);
const emailed = ref<ReceiptSelection>({ kind: "matching" });
/** The chosen payments, or everything the filters and the search show. */
function email(kind: "chosen" | "matching") {
  emailed.value = kind === "chosen"
    ? { kind, payment_ids: selectedIds.value }
    : {
        kind,
        method: filter.value === ANY
          ? undefined
          : filter.value,
        from: from.value || undefined,
        to: to.value || undefined,
        search: term.value.trim() || undefined,
      };
  emailOpen.value = true;
}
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
    accessorFn: item => item.learner.name,
    header: header(t("fees.learner")),
  },
  {
    id: "receipt",
    accessorFn: item => item.receipt_number,
    header: header(t("fees.payment.receipt")),
  },
  {
    id: "date",
    accessorFn: item => item.received_on,
    header: header(t("fees.payment.receivedOn")),
  },
  {
    id: "method",
    accessorFn: item => t(`fees.methods.${item.method}`),
    header: header(t("fees.payment.method")),
  },
  {
    id: "amount",
    accessorFn: item => item.amount_minor,
    header: header(t("fees.amount")),
  },
]);

function receiptLink(payment: Payment) {
  return localePath({
    path: "/fees/receipt",
    query: { learner: payment.learner.id, payment: payment.id },
  });
}

async function onPaid(payment: Payment) {
  if (online.value) await refresh();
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

      <div
        v-if="can('finance.collect')"
        class="flex flex-wrap gap-2"
      >
        <UButton
          :label="t('fees.email.payments.all')"
          icon="i-lucide-mail"
          color="neutral"
          variant="outline"
          :disabled="total === 0 || !online"
          @click="email('matching')"
        />

        <UButton
          :label="t('fees.payment.record')"
          icon="i-lucide-banknote"
          @click="formOpen = true"
        />
      </div>
    </div>

    <OfflineWaitingList
      v-if="unsent.length > 0"
      :title="t('fees.payment.unsent')"
      :items="unsent"
    />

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
        v-model:sorting="sorting"
        v-model:row-selection="selection"
        :data="rows"
        :columns="columns"
        :loading="updating"
        :total="total"
        loaded
        :page-size="LIST_PAGE"
        :get-row-id="(item: Payment) => item.id"
        @select="openReceipt"
      >
        <template #empty>
          <AppEmpty
            icon="i-lucide-banknote"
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
        color="neutral"
        variant="outline"
        size="sm"
        :disabled="selectedIds.length > MAX_PRINT || !online"
      />

      <UButton
        v-if="can('finance.collect')"
        :label="t('fees.email.payments.many')"
        icon="i-lucide-mail"
        size="sm"
        :disabled="selectedIds.length > MAX_EMAIL_DOCUMENTS || !online"
        @click="email('chosen')"
      />
    </AppSelectionBar>

    <FeesEmailForm
      v-if="can('finance.collect')"
      v-model:open="emailOpen"
      :institution="institution"
      :target="{ of: 'payments', selection: emailed }"
      @sent="selection = {}"
    />

    <FeesPaymentForm
      v-model:open="formOpen"
      :institution="institution"
      @saved="onPaid"
    />
  </div>
</template>
