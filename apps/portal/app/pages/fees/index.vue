<script lang="ts" setup>
import type { BillingOverview, Institution, Payment } from "@athena/contracts";

const { institution } = defineProps<{ institution: Institution }>();

const { t, locale } = useI18n();
const localePath = useLocalePath();
const { can } = usePermissions();
const money = useMoney(() => institution.currency);

const paymentOpen = ref<boolean>(false);

const { data, status, error, refresh } = useFetch<{ data: BillingOverview }>("/api/fees/overview", {
  method: "GET",
  key: () => `fees-overview-${institution.id}`,
  query: { institution_id: institution.id },
  lazy: true,
  getCachedData: getCachedFetchData,
});

const overview = computed<BillingOverview | null>(() => data.value?.data ?? null);
const summary = computed(() => overview.value?.summary ?? null);
const overdue = computed(() => overview.value?.overdue ?? []);
const loading = computed<boolean>(() =>
  (status.value === "pending" || status.value === "idle") && !data.value);

async function onPaid(payment: Payment) {
  await refresh();
  await navigateTo(localePath({
    path: "/fees/receipt",
    query: { learner: payment.learner.id, payment: payment.id },
  }));
}
</script>

<template>
  <div class="space-y-6">
    <div
      v-if="can('finance.collect')"
      class="flex justify-end"
    >
      <UButton
        :label="t('fees.payment.record')"
        icon="i-lucide-banknote"
        @click="paymentOpen = true"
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

      <AppEmpty
        v-else-if="summary && summary.billed_minor === 0 && summary.collected_minor === 0"
        key="empty"
        icon="i-lucide-wallet"
        :title="t('fees.overview.empty.title')"
        :description="t('fees.overview.empty.description')"
        :actions="can('finance.manage')
          ? [{ label: t('fees.structures.create'), icon: 'i-lucide-list-tree', to: localePath('/fees/structures') }]
          : []"
        class="surface py-16"
      />

      <div
        v-else-if="overview && summary"
        key="content"
        class="space-y-6"
      >
        <FeesSummary
          :summary="summary"
          :charts="false"
        />

        <FeesOverviewCharts
          v-if="summary.billed_minor > 0"
          :overview="overview"
          :institution="institution"
        />

        <section
          v-if="overdue.length > 0"
          class="surface overflow-hidden"
        >
          <header class="flex items-center justify-between gap-3 border-b border-default px-5 py-3">
            <h3 class="font-semibold text-highlighted">
              {{ t("fees.overview.overdue") }}
            </h3>

            <UButton
              :label="t('fees.overview.allOverdue')"
              :to="localePath({ path: '/fees/invoices', query: { state: 'overdue' } })"
              color="neutral"
              variant="link"
              size="sm"
              trailing-icon="i-lucide-arrow-right"
            />
          </header>

          <ul class="divide-y divide-default">
            <li
              v-for="invoice in overdue"
              :key="invoice.id"
            >
              <ULink
                :to="localePath(`/fees/accounts/${invoice.learner.id}`)"
                class="flex items-center justify-between gap-4 px-5 py-3 text-sm hover:bg-elevated/50"
              >
                <LearnersAvatar
                  :learner-id="invoice.learner.id"
                  :name="invoice.learner.name"
                />

                <span class="min-w-0 flex-1">
                  <span class="block truncate font-medium text-highlighted">{{ invoice.learner.name }}</span>

                  <span class="block truncate text-muted">
                    {{ invoice.title }} · {{ t("fees.dueOn", { date: formatDay(invoice.due_on, locale) }) }}
                  </span>
                </span>

                <span class="font-medium tabular-nums text-error">{{ money(invoice.balance_minor) }}</span>
              </ULink>
            </li>
          </ul>
        </section>
      </div>
    </div>

    <FeesPaymentForm
      v-model:open="paymentOpen"
      :institution="institution"
      @saved="onPaid"
    />
  </div>
</template>
