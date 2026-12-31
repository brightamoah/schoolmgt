<script lang="ts" setup>
import type { Institution, InvoiceDesign, LearnerAccount, Payment } from "@athena/contracts";

const { institution } = defineProps<{ institution: Institution }>();

definePageMeta({
  pageHeading: false,
});

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();

const learnerId = computed<string>(() => String(route.query.learner ?? ""));

const { data, status, error, refresh } = useCachedFetch<{ data: LearnerAccount }>(() => `/api/fees/accounts/${learnerId.value}`, {
  key: () => `fees-account-${learnerId.value}`,
  query: { institution_id: institution.id },
});
const { data: designData, status: designStatus } = useCachedFetch<{ data: InvoiceDesign }>("/api/fees/invoice-design", {
  key: () => `invoice-design-${institution.id}`,
  query: { institution_id: institution.id },
});
const account = computed<LearnerAccount | null>(() => data.value?.data ?? null);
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
const payment = computed<Payment | null>(() =>
  account.value?.payments.find(item => item.id === route.query.payment) ?? null);
const loading = computed<boolean>(() => ((status.value === "pending" || status.value === "idle") && !data.value)
  // The colours must not change while somebody looks at it.
  || (designStatus.value === "pending" && !designData.value));
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3 print:hidden">
      <UButton
        :label="t('fees.receipt.back')"
        :to="localePath(`/fees/accounts/${learnerId}`)"
        icon="i-lucide-arrow-left"
        color="neutral"
        variant="ghost"
        class="-ms-2.5"
      />

      <AppPdfActions
        v-if="payment"
        sheets=".sheet-frame > .sheet"
        :options="receiptPdf"
        :name="`${payment.receipt_number} ${payment.learner.name}`"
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

      <FeesSheetFrame
        v-else-if="payment && account"
        key="receipt"
        :paper="receiptPaper"
      >
        <FeesReceipt
          :payment="payment"
          :institution="institution"
          :design="designData?.data"
          :owed-minor="account.owed_minor"
        />
      </FeesSheetFrame>

      <AppEmpty
        v-else
        key="missing"
        icon="i-lucide-receipt"
        :title="t('apiErrors.PAYMENT_NOT_FOUND')"
        class="surface py-16"
      />
    </div>
  </div>
</template>
