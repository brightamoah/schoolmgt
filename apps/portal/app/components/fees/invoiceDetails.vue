<script lang="ts" setup>
import type { Institution, Invoice, InvoiceDetail, LearnerAccount } from "@athena/contracts";

/** One invoice in full, with what can be done about it. */
const { institution, invoice } = defineProps<{
  institution: Institution;
  invoice: Invoice;
}>();

const emit = defineEmits<{ changed: [] }>();
const open = defineModel<boolean>("open", { default: false });

const { t, locale } = useI18n();
const localePath = useLocalePath();
const { can } = usePermissions();
const { run, pending } = useApiAction();
const money = useMoney(() => invoice.currency);

const { data, status, error, refresh } = useCachedFetch<{ data: LearnerAccount }>(() => `/api/fees/accounts/${invoice.learner.id}`, {
  key: () => `fees-account-${invoice.learner.id}`,
  query: { institution_id: institution.id },
});
const account = computed<LearnerAccount | null>(() => data.value?.data ?? null);
const detail = computed<InvoiceDetail | null>(() =>
  account.value?.invoices.find(item => item.id === invoice.id) ?? null);
/** The list's figures until the full invoice is here. */
const shown = computed<Invoice>(() => detail.value ?? invoice);
const loading = computed<boolean>(() => (status.value === "pending" || status.value === "idle") && !detail.value);

const amounts = computed(() => [
  { key: "total", value: shown.value.total_minor },
  { key: "paid", value: shown.value.paid_minor },
  { key: "balance", value: shown.value.balance_minor },
]);
const facts = computed(() => [
  {
    key: "learner",
    icon: "i-lucide-user-round",
    label: t("fees.learner"),
    value: shown.value.learner.name,
  },
  {
    key: "admission",
    icon: "i-lucide-hash",
    label: t("learners.form.admissionNumber"),
    value: shown.value.learner.admission_number,
  },
  {
    key: "class",
    icon: "i-lucide-users-round",
    label: t("fees.issueForm.class"),
    value: shown.value.learner.class_name ?? t("learners.notPlaced"),
  },
  {
    key: "issued",
    icon: "i-lucide-calendar",
    label: t("fees.document.issued"),
    value: formatDay(shown.value.issued_on, locale.value),
  },
  {
    key: "due",
    icon: "i-lucide-calendar-clock",
    label: t("fees.due"),
    value: formatDay(shown.value.due_on, locale.value),
  },
]);

const printLink = computed(() => localePath({
  path: "/invoices",
  query: { school: institution.id, invoice: invoice.id },
}));

const changeOpen = ref<boolean>(false);
const kind = ref<"cancel" | "discount">("discount");
function start(next: "cancel" | "discount") {
  kind.value = next;
  changeOpen.value = true;
}
async function change(input: { reason: string; amount_minor: number | null }) {
  const result = await run(() => $fetch(`/api/fees/invoices/${invoice.id}/${kind.value}`, {
    method: "POST",
    body: {
      institution_id: institution.id,
      reason: input.reason,
      ...(kind.value === "discount"
        ? { amount_minor: input.amount_minor }
        : {}),
    },
  }));
  if (!result) return;
  changeOpen.value = false;
  emit("changed");
  await refresh();
}

const emailOpen = ref<boolean>(false);
const paymentOpen = ref<boolean>(false);
function paid() {
  emit("changed");
  void refresh();
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="shown.title"
    :description="shown.invoice_number"
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <div class="space-y-6">
        <UBadge
          :label="t(`fees.states.${shown.state}`)"
          :color="invoiceStateColor[shown.state]"
          variant="subtle"
        />

        <dl class="grid grid-cols-3 gap-2 sm:gap-4">
          <div
            v-for="amount in amounts"
            :key="amount.key"
            class="min-w-0 space-y-1"
          >
            <dt class="text-xs sm:text-sm text-muted">
              {{ t(`fees.details.${amount.key}`) }}
            </dt>

            <dd
              class="break-words text-sm font-semibold tabular-nums sm:text-lg"
              :class="amount.key === 'balance' && shown.state === 'overdue' ? 'text-error' : 'text-highlighted'"
            >
              {{ money(amount.value) }}
            </dd>
          </div>
        </dl>

        <dl class="divide-y divide-default border-y border-default text-sm">
          <div
            v-for="fact in facts"
            :key="fact.key"
            class="flex items-center justify-between gap-4 py-2.5"
          >
            <dt class="flex items-center gap-2 text-muted">
              <UIcon
                :name="fact.icon"
                class="size-4 text-dimmed"
              />
              {{ fact.label }}
            </dt>

            <dd class="min-w-0 truncate text-default">
              {{ fact.value }}
            </dd>
          </div>
        </dl>

        <section class="space-y-2">
          <h3 class="text-base font-semibold text-highlighted">
            {{ t("fees.lines.title") }}
          </h3>

          <SettingsSkeleton
            v-if="loading"
            :rows="2"
          />

          <AppLoadError
            v-else-if="error || !detail"
            :title="t('fees.loadError')"
            :error="error"
            @retry="refresh()"
          />

          <dl
            v-else
            class="space-y-2 text-sm"
          >
            <div
              v-for="line in detail.lines"
              :key="line.id"
              class="flex justify-between gap-4"
            >
              <dt>{{ line.description }}</dt>

              <dd
                class="tabular-nums"
                :class="line.kind === 'discount' ? 'text-success' : 'text-highlighted'"
              >
                {{ line.kind === "discount" ? "−" : "" }}{{ money(line.amount_minor) }}
              </dd>
            </div>
          </dl>

          <p
            v-if="shown.cancel_reason"
            class="text-sm text-muted"
          >
            {{ t("fees.reason") }}: {{ shown.cancel_reason }}
          </p>
        </section>

        <UButton
          :to="localePath(`/fees/accounts/${invoice.learner.id}`)"
          :label="t('fees.details.account')"
          trailing-icon="i-lucide-arrow-right"
          color="neutral"
          variant="link"
          class="p-0"
        />
      </div>

      <FeesReasonForm
        v-model:open="changeOpen"
        :title="t(`fees.${kind}.title`)"
        :description="t(`fees.${kind}.description`)"
        :confirm-label="t(`fees.${kind}.confirm`)"
        :currency="invoice.currency"
        :ask-amount="kind === 'discount'"
        :max-minor="kind === 'discount' ? shown.total_minor : undefined"
        :danger="kind === 'cancel'"
        :pending="pending"
        @submit="change"
      />

      <FeesEmailForm
        v-if="can('finance.manage')"
        v-model:open="emailOpen"
        :institution="institution"
        :target="{ of: 'invoices', selection: { kind: 'chosen', invoice_ids: [invoice.id] } }"
      />

      <FeesPaymentForm
        v-model:open="paymentOpen"
        :institution="institution"
        :learner="invoice.learner"
        :suggested-minor="shown.balance_minor"
        @saved="paid"
      />
    </template>

    <template #footer>
      <div class="flex w-full flex-wrap justify-end gap-2">
        <template v-if="can('finance.manage') && shown.state !== 'cancelled'">
          <UButton
            :label="t('fees.cancel.action')"
            icon="i-lucide-ban"
            color="error"
            variant="ghost"
            class="me-auto"
            @click="start('cancel')"
          />

          <UButton
            :label="t('fees.discount.action')"
            icon="i-lucide-badge-percent"
            color="neutral"
            variant="outline"
            @click="start('discount')"
          />

          <UButton
            :label="t('fees.email.action')"
            icon="i-lucide-mail"
            color="neutral"
            variant="outline"
            @click="emailOpen = true"
          />
        </template>

        <UButton
          :to="printLink"
          target="_blank"
          :label="t('fees.details.print')"
          icon="i-lucide-printer"
          color="neutral"
          variant="outline"
        />

        <UButton
          v-if="can('finance.collect') && shown.state !== 'cancelled' && shown.balance_minor > 0"
          :label="t('fees.payment.record')"
          icon="i-lucide-banknote"
          @click="paymentOpen = true"
        />
      </div>
    </template>
  </USlideover>
</template>
