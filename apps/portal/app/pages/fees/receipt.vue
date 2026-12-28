<script lang="ts" setup>
import type { Institution, LearnerAccount, Payment } from "@athena/contracts";

const { institution } = defineProps<{ institution: Institution }>();

definePageMeta({
  pageHeading: false,
});

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();

const learnerId = computed<string>(() => String(route.query.learner ?? ""));

const { data, status, error, refresh } = useFetch<{ data: LearnerAccount }>(() => `/api/fees/accounts/${learnerId.value}`, {
  method: "GET",
  key: () => `fees-receipt-${learnerId.value}`,
  query: { institution_id: institution.id },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const account = computed<LearnerAccount | null>(() => data.value?.data ?? null);
const payment = computed<Payment | null>(() =>
  account.value?.payments.find(item => item.id === route.query.payment) ?? null);
const loading = computed<boolean>(() => (status.value === "pending" || status.value === "idle") && !data.value);

function print() {
  window.print();
}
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

      <UButton
        v-if="payment"
        :label="t('fees.receipt.print')"
        icon="i-lucide-printer"
        @click="print"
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

      <FeesReceipt
        v-else-if="payment && account"
        key="receipt"
        :payment="payment"
        :institution="institution"
        :owed-minor="account.owed_minor"
      />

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

<style>
/* Print only the receipt: the dashboard chrome stays on screen. */
@media print {
  body:has(.print-sheet) * {
    visibility: hidden;
  }

  .print-sheet,
  .print-sheet * {
    visibility: visible !important;
  }

  .print-sheet {
    position: absolute;
    inset: 0 auto auto 0;
    width: 100%;
    max-width: none;
    border: 0;
    box-shadow: none;
  }
}
</style>
