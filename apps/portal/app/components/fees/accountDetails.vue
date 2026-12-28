<script lang="ts" setup>
import type { InvoiceDetail, LearnerAccount, Payment } from "@athena/contracts";

/** What a learner owes and has paid. Staff add their actions through the slots; families only read. */
const { account } = defineProps<{ account: LearnerAccount }>();

defineSlots<{
  invoice?: (props: { invoice: InvoiceDetail }) => unknown;
  payment?: (props: { payment: Payment }) => unknown;
}>();

const { t, locale } = useI18n();

const stats = computed(() => {
  const value = account;
  return [
    {
      key: "billed",
      amount: value.billed_minor,
      tone: "text-highlighted",
    },
    {
      key: "paid",
      amount: value.paid_minor,
      tone: "text-highlighted",
    },
    {
      key: "owed",
      amount: value.owed_minor,
      tone: value.overdue_minor > 0
        ? "text-error"
        : "text-highlighted",
    },
    {
      key: "credit",
      amount: value.credit_minor,
      tone: value.credit_minor > 0
        ? "text-success"
        : "text-highlighted",
    },
  ];
});
</script>

<template>
  <div class="space-y-6">
    <dl class="surface grid grid-cols-2 overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-default">
      <div
        v-for="stat in stats"
        :key="stat.key"
        class="space-y-1 p-3.5 sm:p-5"
      >
        <dt class="text-xs sm:text-sm text-muted">
          {{ t(`fees.account.${stat.key}`) }}
        </dt>

        <dd
          class="break-words text-base font-semibold tracking-tight tabular-nums sm:text-xl"
          :class="stat.tone"
        >
          {{ formatMoney(stat.amount, account.currency, locale) }}
        </dd>
      </div>
    </dl>

    <section class="surface overflow-hidden">
      <h3 class="border-b border-default px-5 py-3 font-semibold text-highlighted">
        {{ t("fees.tabs.invoices") }}
      </h3>

      <p
        v-if="account.invoices.length === 0"
        class="px-5 py-8 text-center text-sm text-muted"
      >
        {{ t("fees.account.noInvoices") }}
      </p>

      <ul class="divide-y divide-default">
        <li
          v-for="invoice in account.invoices"
          :key="invoice.id"
          class="space-y-3 px-5 py-4 text-sm"
        >
          <div class="flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap">
            <div class="min-w-0">
              <p class="flex flex-wrap items-center gap-2 font-medium text-highlighted">
                {{ invoice.title }}
                <UBadge
                  :label="t(`fees.states.${invoice.state}`)"
                  :color="invoiceStateColor[invoice.state]"
                  variant="subtle"
                  size="sm"
                />
              </p>

              <p class="text-muted">
                {{ invoice.invoice_number }} · {{ t("fees.dueOn", { date: formatDay(invoice.due_on, locale) }) }}
              </p>

              <p
                v-if="invoice.cancel_reason"
                class="text-muted"
              >
                {{ t("fees.reason") }}: {{ invoice.cancel_reason }}
              </p>
            </div>

            <div class="flex items-center gap-2">
              <div class="text-end tabular-nums">
                <p class="font-medium text-highlighted">
                  {{ formatMoney(invoice.total_minor, invoice.currency, locale) }}
                </p>

                <p
                  v-if="invoice.balance_minor > 0"
                  class="text-muted"
                >
                  {{ t("fees.stillOwed", { amount: formatMoney(invoice.balance_minor, invoice.currency, locale) }) }}
                </p>
              </div>

              <slot
                name="invoice"
                :invoice="invoice"
              />
            </div>
          </div>

          <dl class="space-y-1 text-muted">
            <div
              v-for="line in invoice.lines"
              :key="line.id"
              class="flex justify-between gap-4"
            >
              <dt>{{ line.description }}</dt>

              <dd class="tabular-nums">
                {{ line.kind === "discount" ? "−" : "" }}{{ formatMoney(line.amount_minor, invoice.currency, locale) }}
              </dd>
            </div>
          </dl>
        </li>
      </ul>
    </section>

    <section class="surface overflow-hidden">
      <h3 class="border-b border-default px-5 py-3 font-semibold text-highlighted">
        {{ t("fees.tabs.payments") }}
      </h3>

      <AppEmpty
        v-if="account.payments.length === 0"
        size="sm"
        icon="i-lucide-banknote"
        :title="t('fees.payment.empty')"
        :description="t('fees.payment.emptyHint')"
        class="px-5 py-8"
      />

      <ul class="divide-y divide-default">
        <li
          v-for="payment in account.payments"
          :key="payment.id"
          class="flex flex-wrap items-start justify-between gap-3 px-4 py-4 text-sm sm:flex-nowrap sm:px-5"
        >
          <div class="min-w-0">
            <p class="flex flex-wrap items-center gap-2 font-medium text-highlighted">
              {{ formatDay(payment.received_on, locale) }} · {{ t(`fees.methods.${payment.method}`) }}
              <UBadge
                v-if="payment.status === 'reversed'"
                :label="t('fees.payment.reversed')"
                color="error"
                variant="subtle"
                size="sm"
              />
            </p>

            <p class="text-muted">
              {{ [payment.receipt_number, payment.reference, payment.reversal_reason].filter(Boolean).join(" · ") }}
            </p>
          </div>

          <div class="flex items-center gap-1">
            <span
              class="font-medium tabular-nums"
              :class="payment.status === 'reversed' ? 'text-dimmed line-through' : 'text-highlighted'"
            >
              {{ formatMoney(payment.amount_minor, payment.currency, locale) }}
            </span>

            <slot
              name="payment"
              :payment="payment"
            />
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
