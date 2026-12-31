<script lang="ts" setup>
import type { InvoiceDesign, PaymentListResponse } from "@athena/contracts";

/** Receipts to print together: the payments in `ids`, or everything a filter finds. */
definePageMeta({
  layout: "document",
  middleware: ["auth", "permission"],
  permission: "finance.view",
  pageTitle: "fees.receipt.many",
});

const PAGE_SIZE = 50;

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const { institutions, current } = useCurrentInstitution();

function param(name: string): string | undefined {
  const value = route.query[name];
  return typeof value === "string" && value
    ? value
    : undefined;
}
const schoolId = computed<string | undefined>(() => param("school") ?? current.value?.id);
const institution = computed(() => institutions.value.find(item => item.id === schoolId.value) ?? null);
const page = computed<number>({
  get: () => Math.max(1, Number(param("page")) || 1),
  set: value => void router.replace({
    query: { ...route.query, page: value },
  }),
});

const { data, status, error, refresh } = useFetch<PaymentListResponse>("/api/fees/payments", {
  method: "GET",
  key: () => `receipts-${schoolId.value}-${route.fullPath}`,
  query: computed(() => ({
    institution_id: schoolId.value,
    ids: param("ids"),
    method: param("method"),
    from: param("from"),
    to: param("to"),
    search: param("search"),
    page: page.value,
    page_size: PAGE_SIZE,
  })),
  lazy: true,
  immediate: Boolean(schoolId.value),
});
useWhenSchoolKnown(schoolId, [refresh]);
const { data: designData } = useCachedFetch<{ data: InvoiceDesign }>("/api/fees/invoice-design", {
  key: () => `invoice-design-${schoolId.value}`,
  query: { institution_id: schoolId },
  immediate: Boolean(schoolId.value),
});
const receiptPaper = computed(() => designData.value?.data.receipt_paper_size ?? "a5");
const receiptPdf = computed(() => receiptPdfOptions(receiptPaper.value));
useHead({
  style: [
    {
      key: "receipt-paper",
      innerHTML: computed<string>(() => `@page { size: ${PAPER[receiptPaper.value].css}; margin: 0; }`),
      tagPriority: "low",
    },
  ],
});
const payments = computed(() => data.value?.data ?? []);
const total = computed<number>(() => data.value?.meta.total ?? 0);
const loading = computed<boolean>(() => (status.value === "pending" || status.value === "idle") && !data.value);
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6 print:max-w-none">
    <div class="flex flex-wrap items-center justify-between gap-3 print:hidden">
      <div>
        <h1 class="text-lg font-semibold tracking-tight text-highlighted">
          {{ t("fees.receipt.many") }}
        </h1>

        <p class="text-sm text-muted">
          {{ t("fees.export.hint") }}
        </p>
      </div>

      <AppPdfActions
        sheets=".sheet-frame > .sheet"
        :options="receiptPdf"
        :name="t('fees.receipt.many')"
        :disabled="payments.length === 0"
      />
    </div>

    <SettingsSkeleton
      v-if="loading"
      :rows="6"
    />

    <AppLoadError
      v-else-if="error"
      :title="t('fees.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <AppEmpty
      v-else-if="payments.length === 0 || !institution"
      icon="i-lucide-receipt"
      :title="t('fees.payment.empty')"
      class="surface py-16"
    />

    <template v-else>
      <UPagination
        v-if="total > PAGE_SIZE"
        v-model:page="page"
        :total="total"
        :items-per-page="PAGE_SIZE"
        class="flex justify-end print:hidden"
      />

      <FeesSheetFrame :paper="receiptPaper">
        <FeesReceipt
          v-for="payment in payments"
          :key="payment.id"
          :payment="payment"
          :institution="institution"
          :design="designData?.data"
        />
      </FeesSheetFrame>
    </template>
  </div>
</template>
