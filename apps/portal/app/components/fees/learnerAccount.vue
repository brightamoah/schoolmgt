<script lang="ts" setup>
import type { Institution, InvoiceDetail, LearnerAccount, Payment } from "@athena/contracts";
import type { DropdownMenuItem } from "@nuxt/ui";

const { institution, learnerId } = defineProps<{
  institution: Institution;
  learnerId: string;
}>();

type Change = { kind: "cancel" | "discount"; invoice: InvoiceDetail } | { kind: "reverse"; payment: Payment };

const { t } = useI18n();
const localePath = useLocalePath();
const { can } = usePermissions();
const { run, pending } = useApiAction();

const canManage = computed<boolean>(() => can("finance.manage"));

const { data, status, error, refresh } = useCachedFetch<{ data: LearnerAccount }>(() => `/api/fees/accounts/${learnerId}`, {
  key: () => `fees-account-${learnerId}`,
  query: { institution_id: institution.id },
});
const account = computed<LearnerAccount | null>(() => data.value?.data ?? null);
const loading = computed<boolean>(() => (status.value === "pending" || status.value === "idle") && !data.value);

const { requestsOf } = useOffline();
/** Invoices written on this device that the school does not have yet. */
const unsent = computed(() => requestsOf(["invoice"], learnerId).map(({ id, state, payload, problem }) => ({
  id,
  state,
  title: t("offline.requests.invoice"),
  description: problem?.description ?? payload.detail ?? payload.name,
  to: localePath("/settings/offline"),
})));
watch(() => unsent.value.length, (now, before) => {
  if (now < before) void refresh();
});

const paymentOpen = ref<boolean>(false);
const invoiceOpen = ref<boolean>(false);
const changeOpen = ref<boolean>(false);
const change = ref<Change | null>(null);

function startChange(next: Change) {
  change.value = next;
  changeOpen.value = true;
}

function invoiceActions(invoice: InvoiceDetail): DropdownMenuItem[] {
  return [
    {
      label: t("fees.discount.action"),
      icon: "i-lucide-badge-percent",
      onSelect: () => startChange({ kind: "discount", invoice }),
    },
    {
      label: t("fees.cancel.action"),
      icon: "i-lucide-ban",
      color: "error",
      onSelect: () => startChange({ kind: "cancel", invoice }),
    },
  ];
}

async function submitChange(input: { reason: string; amount_minor: number | null }) {
  const current = change.value;
  if (!current) return;
  const url = current.kind === "reverse"
    ? `/api/fees/payments/${current.payment.id}/reverse`
    : `/api/fees/invoices/${current.invoice.id}/${current.kind}`;
  const result = await run(() => $fetch(url, {
    method: "POST",
    body: {
      institution_id: institution.id,
      reason: input.reason,
      ...(current.kind === "discount"
        ? { amount_minor: input.amount_minor }
        : {}),
    },
  }));
  if (result) {
    changeOpen.value = false;
    await refresh();
  }
}

function exportLink(invoiceId?: string) {
  return localePath({
    path: "/invoices",
    query: { school: institution.id, learner: learnerId, invoice: invoiceId },
  });
}

function receiptLink(payment: Payment) {
  return localePath({
    path: "/fees/receipt",
    query: { learner: learnerId, payment: payment.id },
  });
}
</script>

<template>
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

    <div
      v-else-if="account"
      key="content"
      class="space-y-6"
    >
      <OfflineWaitingList
        v-if="unsent.length > 0"
        :title="t('learners.offline.unsent')"
        :items="unsent"
      />

      <div class="flex flex-wrap items-center justify-end gap-2">
        <UButton
          v-if="account.invoices.length > 0"
          :label="t('fees.export.action')"
          :to="exportLink()"
          target="_blank"
          icon="i-lucide-file-down"
          color="neutral"
          variant="outline"
        />

        <UButton
          v-if="canManage"
          :label="t('fees.invoice.create')"
          icon="i-lucide-file-plus"
          color="neutral"
          variant="outline"
          @click="invoiceOpen = true"
        />

        <UButton
          v-if="can('finance.collect')"
          :label="t('fees.payment.record')"
          icon="i-lucide-banknote"
          @click="paymentOpen = true"
        />
      </div>

      <FeesAccountDetails :account="account">
        <template #invoice="{ invoice }">
          <UButton
            :to="exportLink(invoice.id)"
            target="_blank"
            icon="i-lucide-file-down"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="t('fees.export.one', { number: invoice.invoice_number })"
          />

          <UDropdownMenu
            v-if="canManage && invoice.state !== 'cancelled'"
            :items="invoiceActions(invoice)"
          >
            <UButton
              icon="i-lucide-ellipsis"
              color="neutral"
              variant="ghost"
              size="sm"
              :aria-label="t('common.more')"
            />
          </UDropdownMenu>
        </template>

        <template #payment="{ payment }">
          <UButton
            icon="i-lucide-receipt-text"
            color="neutral"
            variant="ghost"
            size="sm"
            :to="receiptLink(payment)"
            :aria-label="t('fees.payment.openReceipt')"
          />

          <UButton
            v-if="canManage && payment.status === 'recorded'"
            icon="i-lucide-undo-2"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="t('fees.reverse.action')"
            @click="startChange({ kind: 'reverse', payment })"
          />
        </template>
      </FeesAccountDetails>

      <FeesPaymentForm
        v-model:open="paymentOpen"
        :institution="institution"
        :learner="account.learner"
        :suggested-minor="account.owed_minor"
        @saved="refresh()"
      />

      <FeesInvoiceForm
        v-model:open="invoiceOpen"
        :institution="institution"
        :learner="account.learner"
        @saved="refresh()"
      />

      <FeesReasonForm
        v-if="change"
        v-model:open="changeOpen"
        :title="t(`fees.${change.kind}.title`)"
        :description="t(`fees.${change.kind}.description`)"
        :confirm-label="t(`fees.${change.kind}.confirm`)"
        :currency="change.kind === 'reverse' ? change.payment.currency : change.invoice.currency"
        :ask-amount="change.kind === 'discount'"
        :max-minor="change.kind === 'discount' ? change.invoice.total_minor : undefined"
        :danger="change.kind !== 'discount'"
        :pending="pending"
        @submit="submitChange"
      />
    </div>
  </div>
</template>
