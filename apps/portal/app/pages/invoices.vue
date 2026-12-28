<script lang="ts" setup>
import type { InvoiceExportPage } from "@athena/contracts";
import { INVOICE_EXPORT_PAGE_SIZE } from "@athena/contracts";

/**
 * Invoices ready to print or save as PDF: one (`invoice`), one learner's (`learner`) or everything a
 * filter finds. `view=family` reads through the family link instead of the finance permission.
 */
definePageMeta({
  layout: "document",
  middleware: "auth",
  pageTitle: "fees.export.title",
});

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const { current } = useCurrentInstitution();

function param(name: string): string | undefined {
  const value = route.query[name];
  return typeof value === "string" && value
    ? value
    : undefined;
}

const family = computed<boolean>(() => param("view") === "family");
/** The school in the address, or the one the person last worked in. */
const schoolId = computed<string | undefined>(() => param("school") ?? current.value?.id);
const page = computed<number>({
  get: () => Math.max(1, Number(param("page")) || 1),
  set: (value) => {
    void router.replace({
      query: { ...route.query, page: value },
    });
  },
});

const { data, status, error, refresh } = useFetch<{ data: InvoiceExportPage }>(
  () => family.value
    ? `/api/family/learners/${param("learner")}/invoices`
    : "/api/fees/invoices/export",
  {
    method: "GET",
    key: () => `invoice-export-${route.fullPath}-${schoolId.value}`,
    query: computed(() => family.value
      ? {
          invoice_id: param("invoice"),
        }
      : {
          institution_id: schoolId.value,
          invoice_id: param("invoice"),
          learner_id: param("learner"),
          state: param("state"),
          search: param("search"),
          class_group_id: param("class"),
          ids: param("ids"),
          page: page.value,
        }),
    lazy: true,
    immediate: family.value || Boolean(schoolId.value),
  },
);
if (!family.value) useWhenSchoolKnown(schoolId, [refresh]);
const result = computed<InvoiceExportPage | null>(() => data.value?.data ?? null);
const loading = computed<boolean>(() => (status.value === "pending" || status.value === "idle") && !result.value);

/** Browsers offer the page title as the file name. */
const fileName = computed<string>(() => {
  const invoices = result.value?.invoices ?? [];
  const only = invoices.length === 1
    ? invoices[0]
    : null;
  return only
    ? `${only.invoice_number.replaceAll("/", "-")} ${only.learner.name}`
    : t("fees.export.title");
});
useHead({
  title: fileName,
  titleTemplate: title => title ?? "",
  style: [
    {
      key: "invoice-paper",
      innerHTML: computed<string>(() => `@page { size: ${PAPER[result.value?.design.paper_size ?? "a4"].css}; margin: 12mm; }`),
      tagPriority: "low",
    },
  ],
});
</script>

<template>
  <div class="space-y-6">
    <div class="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 print:hidden">
      <div>
        <h1 class="text-lg font-semibold tracking-tight text-highlighted">
          {{ t("fees.export.title") }}
        </h1>

        <p class="text-sm text-muted">
          {{ t("fees.export.hint") }}
        </p>
      </div>

      <AppPdfActions
        sheets=".sheet-frame > .sheet"
        :name="fileName"
        :options="{ paper: result?.design.paper_size, fillPage: true }"
        :disabled="!result || result.invoices.length === 0"
      />
    </div>

    <SettingsSkeleton
      v-if="loading"
      :rows="6"
      class="mx-auto max-w-4xl"
    />

    <AppLoadError
      v-else-if="error"
      :title="t('fees.loadError')"
      :error="error"
      class="mx-auto max-w-4xl"
      @retry="refresh()"
    />

    <AppEmpty
      v-else-if="!result || result.invoices.length === 0"
      icon="i-lucide-file-text"
      :title="t('fees.invoice.empty')"
      class="mx-auto max-w-4xl py-16"
    />

    <template v-else>
      <div
        v-if="result.total > INVOICE_EXPORT_PAGE_SIZE"
        class="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 print:hidden"
      >
        <p class="text-sm text-muted">
          {{ t("fees.export.batches", { total: result.total, size: INVOICE_EXPORT_PAGE_SIZE }) }}
        </p>

        <UPagination
          v-model:page="page"
          :total="result.total"
          :items-per-page="INVOICE_EXPORT_PAGE_SIZE"
        />
      </div>

      <FeesSheetFrame :paper="result.design.paper_size">
        <FeesInvoiceSheet
          v-for="invoice in result.invoices"
          :key="invoice.id"
          :invoice="invoice"
          :institution="result.institution"
          :design="result.design"
        />
      </FeesSheetFrame>
    </template>
  </div>
</template>
