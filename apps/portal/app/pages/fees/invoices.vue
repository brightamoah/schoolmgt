<script lang="ts" setup>
import type {
  AcademicYearListResponse,
  BillingSummary,
  BulkDiscount,
  ClassGroup,
  Institution,
  Invoice,
  InvoiceFilter,
  InvoiceListResponse,
  InvoiceSelection,
} from "@athena/contracts";
import type { SelectMenuItem, TableColumn } from "@nuxt/ui";
import { invoiceFilterSchema, MAX_BULK_INVOICES, MAX_EMAIL_INVOICES, MAX_REMINDER_INVOICES } from "@athena/contracts";

const { institution } = defineProps<{ institution: Institution }>();

const { t, locale } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const { can } = usePermissions();

/** Selects cannot hold an empty value. */
const ALL = "all";
/** What one print page takes. */
const MAX_PRINT = 100;
const terms = useAcademicTerms();
const { run, pending: changing } = useApiAction();
const canManage = computed<boolean>(() => can("finance.manage"));
const formOpen = ref<boolean>(false);
const initial = invoiceFilterSchema.safeParse(route.query.state);
const filter = ref<InvoiceFilter>(initial.success
  ? initial.data
  : "all");

const classId = ref<string>(ALL);
const classFilter = computed<string | undefined>(() => classId.value === ALL
  ? undefined
  : classId.value);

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
} = usePagedList<InvoiceListResponse>("/api/fees/invoices", {
  name: "fees-invoices",
  filters: () => ({
    institution_id: institution.id,
    state: filter.value,
    class_group_id: classFilter.value,
  }),
  searchIn: invoice => [invoice.learner.name, invoice.learner.admission_number, invoice.invoice_number],
  id: invoice => invoice.id,
});

const { data: summaryData, refresh: refreshSummary } = useFetch<{ data: BillingSummary }>("/api/fees/summary", {
  method: "GET",
  key: () => `fees-summary-${institution.id}`,
  query: { institution_id: institution.id },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const { data: yearData } = useFetch<AcademicYearListResponse>("/api/academics/years", {
  method: "GET",
  key: () => `academic-years-${institution.id}`,
  query: { institution_id: institution.id },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const { data: classData } = useFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
  method: "GET",
  key: () => `academic-classes-${institution.id}-all`,
  query: { institution_id: institution.id },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const classItems = computed<SelectMenuItem[]>(() => {
  const years = yearData.value?.data ?? [];
  const year = years.find(item => item.status === "active") ?? years[0];
  return [
    {
      label: t("learners.filters.any", {
        name: terms.value.class.toLowerCase(),
      }),
      value: ALL,
    },
    ...(classData.value?.data ?? [])
      .filter(item => item.academic_year_id === year?.id)
      .map(item => ({ label: item.name, value: item.id })),
  ];
});

async function reload() {
  await Promise.all([
    refresh(),
    refreshSummary(),
  ]);
}

const detailsOpen = ref<boolean>(false);
const opened = ref<Invoice | null>(null);
function openInvoice(_event: Event, row: { original: Invoice }) {
  opened.value = row.original;
  detailsOpen.value = true;
}

/** Kept while searching and moving between pages, so invoices from several pages can be handled together. */
const selection = ref<Record<string, boolean>>({});
const selectedIds = computed<string[]>(() => Object.keys(selection.value).filter(id => selection.value[id]));
watch([filter, classId], () => {
  selection.value = {};
});
const printSelected = computed(() => localePath({
  path: "/invoices",
  query: {
    school: institution.id,
    ids: selectedIds.value.join(","),
  },
}));

const cancelOpen = ref<boolean>(false);
const discountOpen = ref<boolean>(false);
async function changeSelected(kind: "cancel" | "discount", input: { reason: string; discount?: BulkDiscount }) {
  const result = await run(() => $fetch(`/api/fees/invoices/bulk-${kind}`, {
    method: "POST",
    body: { institution_id: institution.id, invoice_ids: selectedIds.value, ...input },
  }));
  if (!result) return;
  cancelOpen.value = false;
  discountOpen.value = false;
  selection.value = {};
  await reload();
}

const confirm = useConfirm();
async function remind() {
  const confirmed = await confirm({
    icon: "i-lucide-mail",
    title: t("fees.remind.title"),
    description: t("fees.remind.description"),
    details: [
      {
        label: t("fees.tabs.invoices"),
        value: String(selectedIds.value.length),
      },
    ],
    confirmLabel: t("fees.remind.action"),
  });
  if (!confirmed) return;
  const result = await run(() => $fetch("/api/fees/reminders", {
    method: "POST",
    body: { institution_id: institution.id, invoice_ids: selectedIds.value },
  }));
  if (result) selection.value = {};
}

const emailOpen = ref<boolean>(false);
const emailed = ref<InvoiceSelection>({ kind: "matching" });
/** The chosen invoices, or everything the filter and the search show. */
function email(kind: "chosen" | "matching") {
  emailed.value = kind === "chosen"
    ? { kind, invoice_ids: selectedIds.value }
    : {
        kind,
        state: filter.value,
        search: term.value.trim() || undefined,
        class_group_id: classFilter.value,
      };
  emailOpen.value = true;
}

/** Exports what the filter and the search show, not only this page. */
const exportLink = computed(() => localePath({
  path: "/invoices",
  query: {
    school: institution.id,
    state: filter.value,
    class: classFilter.value,
    search: term.value.trim() || undefined,
  },
}));

const filterItems = computed<SelectMenuItem[]>(() =>
  invoiceFilterSchema.options.map(value => ({
    label: t(`fees.invoice.filters.${value}`),
    value,
  })));
const columns = computed<TableColumn<Invoice>[]>(() => [
  createSelectColumn<Invoice>({
    all: t("common.table.selectAll"),
    one: item => t("common.table.selectOne", { name: item.invoice_number }),
  }),
  {
    id: "learner",
    accessorFn: item => item.learner.name,
    header: header(t("fees.learner")),
    meta: {
      class: { th: "w-[24%]", td: "" },
    },
  },
  {
    id: "invoice",
    accessorFn: item => item.invoice_number,
    header: header(t("fees.invoice.one")),
    meta: {
      class: { th: "w-[24%]", td: "" },
    },
  },
  {
    id: "due",
    accessorFn: item => item.due_on,
    header: header(t("fees.due")),
  },
  {
    id: "balance",
    accessorFn: item => item.balance_minor,
    header: header(t("fees.balance")),
  },
  {
    id: "state",
    accessorFn: item => t(`fees.states.${item.state}`),
    header: header(t("common.status")),
  },
]);
</script>

<template>
  <div class="space-y-6">
    <FeesSummary
      v-if="summaryData && summaryData.data.billed_minor > 0"
      :summary="summaryData.data"
      :charts="false"
    />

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
          class="min-w-36 flex-1 sm:w-44 sm:flex-none"
        />

        <USelectMenu
          v-if="classItems.length > 1"
          v-model="classId"
          :items="classItems"
          value-key="value"
          :aria-label="terms.class"
          class="min-w-36 flex-1 sm:w-40 sm:flex-none"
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
          v-if="canManage"
          :label="t('fees.email.all')"
          icon="i-lucide-mail"
          color="neutral"
          variant="outline"
          :disabled="total === 0"
          @click="email('matching')"
        />

        <UButton
          v-if="canManage"
          :label="t('fees.issue.action')"
          icon="i-lucide-send"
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
        v-model:sorting="sorting"
        v-model:row-selection="selection"
        :data="rows"
        :columns="columns"
        :loading="updating"
        :total="total"
        loaded
        :page-size="LIST_PAGE"
        :get-row-id="(item: Invoice) => item.id"
        @select="openInvoice"
      >
        <template #empty>
          <AppEmpty
            icon="i-lucide-file-text"
            :title="t('fees.invoice.empty')"
          />
        </template>

        <template #learner-cell="{ row }">
          <span class="block truncate font-medium text-highlighted">{{ row.original.learner.name }}</span>

          <span class="block truncate text-xs text-muted">
            {{ [row.original.learner.admission_number, row.original.learner.class_name].filter(Boolean).join(" · ") }}
          </span>
        </template>

        <template #invoice-cell="{ row }">
          <span class="block truncate text-default">{{ row.original.title }}</span>

          <span class="block truncate text-xs text-muted tabular-nums">{{ row.original.invoice_number }}</span>
        </template>

        <template #due-cell="{ row }">
          {{ formatDay(row.original.due_on, locale) }}
        </template>

        <template #balance-cell="{ row }">
          <span class="font-medium tabular-nums text-highlighted">
            {{ formatMoney(row.original.balance_minor, row.original.currency, locale) }}
          </span>

          <span class="block text-xs text-muted tabular-nums">
            {{ t("fees.ofTotal", { amount: formatMoney(row.original.total_minor, row.original.currency, locale) }) }}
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

    <AppSelectionBar
      :count="selectedIds.length"
      @clear="selection = {}"
    >
      <UButton
        :to="selectedIds.length > MAX_PRINT ? undefined : printSelected"
        target="_blank"
        :label="t('fees.details.print')"
        icon="i-lucide-printer"
        color="neutral"
        variant="outline"
        size="sm"
        :disabled="selectedIds.length > MAX_PRINT"
      />

      <template v-if="canManage">
        <UButton
          :label="t('fees.email.action')"
          icon="i-lucide-mail"
          color="neutral"
          variant="outline"
          size="sm"
          :disabled="selectedIds.length > MAX_EMAIL_INVOICES"
          @click="email('chosen')"
        />

        <UButton
          :label="t('fees.remind.action')"
          icon="i-lucide-bell"
          color="neutral"
          variant="outline"
          size="sm"
          :loading="changing"
          :disabled="selectedIds.length > MAX_REMINDER_INVOICES"
          @click="remind"
        />

        <UButton
          :label="t('fees.discount.action')"
          icon="i-lucide-badge-percent"
          color="neutral"
          variant="outline"
          size="sm"
          :disabled="selectedIds.length > MAX_BULK_INVOICES"
          @click="discountOpen = true"
        />

        <UButton
          :label="t('fees.bulk.cancel')"
          icon="i-lucide-ban"
          color="error"
          variant="outline"
          size="sm"
          :disabled="selectedIds.length > MAX_BULK_INVOICES"
          @click="cancelOpen = true"
        />
      </template>
    </AppSelectionBar>

    <FeesInvoiceDetails
      v-if="opened"
      :key="opened.id"
      v-model:open="detailsOpen"
      :institution="institution"
      :invoice="opened"
      @changed="reload"
    />

    <template v-if="canManage">
      <FeesEmailForm
        v-model:open="emailOpen"
        :institution="institution"
        :selection="emailed"
        @sent="selection = {}"
      />

      <FeesIssueForm
        v-model:open="formOpen"
        :institution="institution"
        @saved="reload"
      />

      <FeesBulkDiscountForm
        v-model:open="discountOpen"
        :count="selectedIds.length"
        :currency="institution.currency"
        :pending="changing"
        @submit="changeSelected('discount', $event)"
      />

      <FeesReasonForm
        v-model:open="cancelOpen"
        :title="t('fees.bulk.cancelTitle', { count: selectedIds.length }, selectedIds.length)"
        :description="t('fees.cancel.description')"
        :confirm-label="t('fees.bulk.cancel')"
        :currency="institution.currency"
        danger
        :pending="changing"
        @submit="changeSelected('cancel', { reason: $event.reason })"
      />
    </template>
  </div>
</template>
