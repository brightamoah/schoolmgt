<script lang="ts" setup>
import type { InvoiceDetail, LearnerAccount, Payment } from "@athena/contracts";

/** What a learner owes and has paid. Staff add their actions through the slots; families only read. */
const { account } = defineProps<{ account: LearnerAccount }>();

defineSlots<{
  invoice?: (props: { invoice: InvoiceDetail }) => unknown;
  payment?: (props: { payment: Payment }) => unknown;
}>();

const { t, locale } = useI18n();

const expanded = ref<Record<string, boolean>>({});

watch(() => account.invoices, (list) => {
  const next: Record<string, boolean> = {};
  list.forEach((invoice, index) => {
    const existing = expanded.value[invoice.id];
    next[invoice.id] = existing ?? (list.length <= 2 || (index === 0 && invoice.balance_minor > 0));
  });
  expanded.value = next;
}, { immediate: true });

function toggleInvoice(id: string) {
  expanded.value[id] = !expanded.value[id];
}

const stats = computed(() => {
  const value = account;
  return [
    {
      key: "billed",
      icon: "i-lucide-file-text",
      amount: value.billed_minor,
      tone: "text-highlighted",
    },
    {
      key: "paid",
      icon: "i-lucide-circle-check",
      amount: value.paid_minor,
      tone: "text-highlighted",
    },
    {
      key: "owed",
      icon: "i-lucide-clock",
      amount: value.owed_minor,
      tone: value.overdue_minor > 0
        ? "text-error"
        : "text-highlighted",
    },
    {
      key: "credit",
      icon: "i-lucide-wallet",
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
    <dl class="surface grid grid-cols-2 overflow-hidden lg:grid-cols-4">
      <div
        v-for="(stat, index) in stats"
        :key="stat.key"
        class="space-y-1 p-3.5 sm:p-5"
        :class="[
          index % 2 === 1 ? 'border-s border-default' : '',
          index >= 2 ? 'border-t border-default lg:border-t-0 lg:border-s' : '',
        ]"
      >
        <dt class="flex items-center justify-between gap-2 text-xs text-muted sm:text-sm">
          <span>{{ t(`fees.account.${stat.key}`) }}</span>

          <UIcon
            :name="stat.icon"
            class="size-4 shrink-0 text-dimmed"
          />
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
      <header class="flex items-center justify-between gap-3 border-b border-default px-4 py-3.5 sm:px-5">
        <div class="flex items-center gap-2">
          <UIcon
            name="i-lucide-receipt"
            class="size-4 shrink-0 text-primary"
          />

          <h3 class="text-sm font-semibold text-highlighted sm:text-base">
            {{ t("fees.tabs.invoices") }}
          </h3>
        </div>

        <UBadge
          v-if="account.invoices.length > 0"
          :label="String(account.invoices.length)"
          color="neutral"
          variant="subtle"
          size="sm"
        />
      </header>

      <AppEmpty
        v-if="account.invoices.length === 0"
        size="sm"
        icon="i-lucide-file-text"
        :title="t('fees.account.noInvoices')"
        class="px-5 py-10"
      />

      <ul
        v-else
        class="divide-y divide-default"
      >
        <li
          v-for="invoice in account.invoices"
          :key="invoice.id"
          class="space-y-3.5 p-4 text-sm sm:p-5"
        >
          <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div class="min-w-0 space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-semibold text-highlighted">
                  {{ invoice.title }}
                </span>

                <UBadge
                  :label="t(`fees.states.${invoice.state}`)"
                  :color="invoiceStateColor[invoice.state]"
                  variant="subtle"
                  size="sm"
                />
              </div>

              <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span class="tabular-nums">{{ invoice.invoice_number }}</span>

                <span aria-hidden="true">·</span>

                <span class="inline-flex items-center gap-1 tabular-nums">
                  <UIcon
                    name="i-lucide-calendar"
                    class="size-3.5 shrink-0 text-dimmed"
                  />

                  <span>{{ t("fees.dueOn", { date: formatDay(invoice.due_on, locale) }) }}</span>
                </span>
              </div>

              <p
                v-if="invoice.cancel_reason"
                class="text-xs text-muted"
              >
                {{ t("fees.reason") }}: {{ invoice.cancel_reason }}
              </p>
            </div>

            <div class="flex items-center justify-between gap-3 sm:justify-end">
              <div class="tabular-nums sm:text-end">
                <p class="text-base font-semibold text-highlighted">
                  {{ formatMoney(invoice.total_minor, invoice.currency, locale) }}
                </p>

                <p
                  v-if="invoice.balance_minor > 0"
                  class="text-xs font-medium"
                  :class="invoice.state === 'overdue' ? 'text-error' : 'text-muted'"
                >
                  {{ t("fees.stillOwed", { amount: formatMoney(invoice.balance_minor, invoice.currency, locale) }) }}
                </p>

                <p
                  v-else-if="invoice.state === 'paid'"
                  class="text-xs font-medium text-success"
                >
                  {{ t("fees.states.paid") }}
                </p>
              </div>

              <div
                v-if="$slots.invoice"
                class="flex shrink-0 items-center gap-1 border-s border-default ps-2.5"
              >
                <slot
                  name="invoice"
                  :invoice="invoice"
                />
              </div>
            </div>
          </div>

          <UProgress
            v-if="invoice.paid_minor > 0 && invoice.balance_minor > 0 && invoice.total_minor > 0"
            :model-value="Math.min(invoice.paid_minor, invoice.total_minor)"
            :max="invoice.total_minor"
            size="xs"
            color="primary"
          />

          <div
            v-if="invoice.lines.length > 0"
            class="space-y-2"
          >
            <UButton
              color="neutral"
              variant="ghost"
              size="xs"
              class="-ms-2 text-xs text-muted hover:text-highlighted"
              :trailing-icon="expanded[invoice.id] ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
              :label="t('fees.account.itemCount', { count: invoice.lines.length }, invoice.lines.length)"
              @click="toggleInvoice(invoice.id)"
            />

            <div
              v-if="expanded[invoice.id]"
              class="overflow-hidden rounded-lg border border-default bg-muted/20"
            >
              <div class="flex items-center justify-between border-b border-default bg-muted/40 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
                <span>{{ t("fees.lines.description") }}</span>

                <span>{{ t("fees.amount") }}</span>
              </div>

              <dl class="divide-y divide-default text-sm">
                <div
                  v-for="line in invoice.lines"
                  :key="line.id"
                  class="flex items-center justify-between gap-4 px-3.5 py-2.5"
                >
                  <dt class="flex min-w-0 items-center gap-2 text-default">
                    <span class="truncate">{{ line.description }}</span>

                    <UBadge
                      v-if="line.kind === 'discount'"
                      :label="t('fees.discount.action')"
                      color="success"
                      variant="subtle"
                      size="xs"
                    />
                  </dt>

                  <dd
                    class="shrink-0 font-medium tabular-nums"
                    :class="line.kind === 'discount' ? 'text-success' : 'text-highlighted'"
                  >
                    {{ line.kind === "discount" ? "−" : "" }}{{ formatMoney(line.amount_minor, invoice.currency, locale) }}
                  </dd>
                </div>
              </dl>

              <div class="flex items-center justify-between gap-4 border-t border-default bg-muted/40 px-3.5 py-2.5 text-sm font-semibold">
                <span class="text-muted">{{ t("fees.details.total") }}</span>

                <span class="tabular-nums text-highlighted">
                  {{ formatMoney(invoice.total_minor, invoice.currency, locale) }}
                </span>
              </div>
            </div>
          </div>
        </li>
      </ul>
    </section>

    <section class="surface overflow-hidden">
      <header class="flex items-center justify-between gap-3 border-b border-default px-4 py-3.5 sm:px-5">
        <div class="flex items-center gap-2">
          <UIcon
            name="i-lucide-banknote"
            class="size-4 shrink-0 text-primary"
          />

          <h3 class="text-sm font-semibold text-highlighted sm:text-base">
            {{ t("fees.tabs.payments") }}
          </h3>
        </div>

        <UBadge
          v-if="account.payments.length > 0"
          :label="String(account.payments.length)"
          color="neutral"
          variant="subtle"
          size="sm"
        />
      </header>

      <AppEmpty
        v-if="account.payments.length === 0"
        size="sm"
        icon="i-lucide-banknote"
        :title="t('fees.payment.empty')"
        :description="t('fees.payment.emptyHint')"
        class="px-5 py-10"
      />

      <ul
        v-else
        class="divide-y divide-default"
      >
        <li
          v-for="payment in account.payments"
          :key="payment.id"
          class="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-sm sm:flex-nowrap sm:px-5"
        >
          <div class="min-w-0 space-y-0.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-medium text-highlighted tabular-nums">
                {{ formatDay(payment.received_on, locale) }}
              </span>

              <UBadge
                :label="t(`fees.methods.${payment.method}`)"
                color="neutral"
                variant="subtle"
                size="sm"
              />

              <UBadge
                v-if="payment.status === 'reversed'"
                :label="t('fees.payment.reversed')"
                color="error"
                variant="subtle"
                size="sm"
              />
            </div>

            <p class="truncate text-xs text-muted tabular-nums">
              {{ [payment.receipt_number, payment.reference, payment.reversal_reason].filter(Boolean).join(" · ") }}
            </p>
          </div>

          <div class="flex shrink-0 items-center gap-2">
            <span
              class="font-semibold tabular-nums"
              :class="payment.status === 'reversed' ? 'text-dimmed line-through' : 'text-highlighted'"
            >
              {{ formatMoney(payment.amount_minor, payment.currency, locale) }}
            </span>

            <div
              v-if="$slots.payment"
              class="flex items-center gap-1 border-s border-default ps-2"
            >
              <slot
                name="payment"
                :payment="payment"
              />
            </div>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
