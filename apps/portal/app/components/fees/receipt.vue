<script lang="ts" setup>
import type { Institution, Payment } from "@athena/contracts";

const { payment, institution, owedMinor = null } = defineProps<{
  payment: Payment;
  institution: Institution;
  /** What the learner owes now; left out when several receipts are printed together. */
  owedMinor?: number | null;
}>();

const { t, locale } = useI18n();
const money = useMoney(() => payment.currency);

const rows = computed(() => [
  {
    label: t("fees.learner"),
    value: `${payment.learner.name} (${payment.learner.admission_number})`,
  },
  {
    label: t("fees.payment.receivedOn"),
    value: formatDay(payment.received_on, locale.value),
  },
  {
    label: t("fees.payment.method"),
    value: [
      t(`fees.methods.${payment.method}`),
      payment.reference,
    ].filter(Boolean).join(" · "),
  },
  ...(payment.paid_by
    ? [
        {
          label: t("fees.payment.paidBy"),
          value: payment.paid_by,
        },
      ]
    : []),
]);
</script>

<template>
  <article class="print-sheet surface mx-auto max-w-2xl space-y-6 p-4 sm:p-8">
    <header class="flex items-start justify-between gap-4 border-b border-default pb-5">
      <div>
        <p class="text-lg font-semibold tracking-tight text-highlighted">
          {{ institution.name }}
        </p>

        <p class="text-sm text-muted">
          {{ t("fees.receipt.title") }}
        </p>
      </div>

      <p class="text-end text-sm font-medium tabular-nums text-highlighted">
        {{ payment.receipt_number }}
      </p>
    </header>

    <UAlert
      v-if="payment.status === 'reversed'"
      color="error"
      variant="subtle"
      :title="t('fees.receipt.reversed')"
      :description="payment.reversal_reason ?? undefined"
    />

    <dl class="space-y-2 text-sm">
      <div
        v-for="row in rows"
        :key="row.label"
        class="grid gap-0.5 sm:grid-cols-[10rem_1fr] sm:gap-4"
      >
        <dt class="text-muted">
          {{ row.label }}
        </dt>

        <dd class="text-highlighted">
          {{ row.value }}
        </dd>
      </div>
    </dl>

    <p class="flex items-baseline justify-between border-y border-default py-4">
      <span class="text-sm text-muted">{{ t("fees.receipt.amount") }}</span>

      <span class="text-2xl font-semibold tracking-tight tabular-nums text-highlighted">{{ money(payment.amount_minor) }}</span>
    </p>

    <dl
      v-if="payment.allocations.length > 0"
      class="space-y-2 text-sm"
    >
      <div
        v-for="item in payment.allocations"
        :key="item.invoice_number"
        class="flex justify-between gap-4"
      >
        <dt class="text-default">
          {{ item.title }} <span class="text-muted">· {{ item.invoice_number }}</span>
        </dt>

        <dd class="tabular-nums text-highlighted">
          {{ money(item.amount_minor) }}
        </dd>
      </div>
    </dl>

    <p
      v-if="owedMinor !== null"
      class="flex justify-between text-sm"
    >
      <span class="text-muted">{{ t("fees.receipt.owed") }}</span>

      <span class="font-medium tabular-nums text-highlighted">{{ money(owedMinor) }}</span>
    </p>
  </article>
</template>
