<script lang="ts" setup>
import type { Institution, InvoiceDesign, LearnerAccount, Payment } from "@athena/contracts";
import { temporaryReference } from "~/lib/device/paymentChange";

const { institution } = defineProps<{ institution: Institution }>();

definePageMeta({
  pageHeading: false,
});

const { t } = useI18n();
const { can } = usePermissions();
const localePath = useLocalePath();
const route = useRoute();

const { online, newPayments, sentPayments } = useOffline();
const emailOpen = ref<boolean>(false);

const learnerId = computed<string>(() => String(route.query.learner ?? ""));
const paymentId = computed<string>(() => String(route.query.payment ?? ""));
/** Received on this device and not at the school yet. */
const unsent = computed(() => newPayments.value.find(change => change.target === paymentId.value) ?? null);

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
const payment = computed<Payment | null>(() => unsent.value?.payload.payment
  ?? account.value?.payments.find(item => item.id === paymentId.value)
  ?? null);
watch(() => sentPayments.value[paymentId.value], async (id) => {
  if (!id) return;
  // The school has it now, with what it paid for and its final number.
  await refresh();
  await navigateTo({
    query: { ...route.query, payment: id },
  }, { replace: true });
}, { immediate: import.meta.client });
const loading = computed<boolean>(() => (!unsent.value && (status.value === "pending" || status.value === "idle") && !data.value)
  // The colours must not change while somebody looks at it.
  || (designStatus.value === "pending" && !designData.value));
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3 print:hidden">
      <UButton
        :label="t(unsent ? 'fees.receipt.backToPayments' : 'fees.receipt.back')"
        :to="localePath(unsent ? '/fees/payments' : `/fees/accounts/${learnerId}`)"
        icon="i-lucide-arrow-left"
        color="neutral"
        variant="ghost"
        class="-ms-2.5"
      />

      <div
        v-if="payment"
        class="flex flex-wrap items-center gap-2"
      >
        <UButton
          v-if="can('finance.collect') && !unsent && payment.status === 'recorded'"
          :label="t('fees.email.action')"
          icon="i-lucide-mail"
          color="neutral"
          variant="outline"
          :disabled="!online"
          @click="emailOpen = true"
        />

        <AppPdfActions
          sheets=".sheet-frame > .sheet"
          :options="receiptPdf"
          :name="`${payment.receipt_number || temporaryReference(payment.id)} ${payment.learner.name}`"
        />
      </div>
    </div>

    <UAlert
      v-if="unsent"
      :color="unsent.state === 'refused' ? 'error' : 'info'"
      variant="subtle"
      :icon="unsent.state === 'refused' ? 'i-lucide-circle-alert' : 'i-lucide-hard-drive-download'"
      :title="unsent.problem?.title ?? t('offline.saved.title')"
      :description="unsent.problem?.description ?? t(unsent.payload.payment.receipt_number ? 'fees.receipt.unsentNumbered' : 'fees.receipt.unsent')"
      class="print:hidden"
    />

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="4"
      />

      <AppLoadError
        v-else-if="error && !unsent"
        key="error"
        :title="t('fees.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <FeesSheetFrame
        v-else-if="payment"
        key="receipt"
        :paper="receiptPaper"
      >
        <FeesReceipt
          :payment="payment"
          :institution="institution"
          :design="designData?.data"
          :owed-minor="unsent ? null : account?.owed_minor"
          :unsent="Boolean(unsent)"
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

    <FeesEmailForm
      v-if="payment && !unsent && can('finance.collect')"
      v-model:open="emailOpen"
      :institution="institution"
      :target="{ of: 'payments', selection: { kind: 'chosen', payment_ids: [payment.id] } }"
    />
  </div>
</template>
