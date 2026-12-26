<script lang="ts" setup>
import type { FamilyPage } from "@athena/contracts";
import type { SelectMenuItem, TabsItem } from "@nuxt/ui";

definePageMeta({
  layout: "dashboard",
  middleware: "auth",
  pageTitle: "family.title",
  pageDescription: "family.description",
  pageWidth: "lg",
});

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const localePath = useLocalePath();
const { learners, loading: loadingLearners, error: learnersError, refresh: refreshLearners } = useFamilyLearners();

const selectedId = computed<string | null>(() => {
  const wanted = String(route.query.learner ?? "");
  return (learners.value.find(item => item.id === wanted) ?? learners.value[0])?.id ?? null;
});
const termId = ref<string | undefined>(undefined);
const tab = ref<string>("results");

function select(id: string) {
  termId.value = undefined;
  void router.replace({
    query: { learner: id },
  });
}

const { data, status, error, refresh } = useFetch<{ data: FamilyPage }>(() => `/api/family/learners/${selectedId.value}`, {
  method: "GET",
  key: () => `family-${selectedId.value}-${termId.value ?? "latest"}`,
  query: { academic_period_id: termId },
  lazy: true,
  server: false,
  immediate: false,
  watch: false,
});
watch([selectedId, termId], ([id]) => {
  if (id) void refresh();
}, { immediate: true });

/** Never show one child's page under another child's name while the next one loads. */
const page = computed<FamilyPage | null>(() => {
  const value = data.value?.data ?? null;
  return value?.learner.id === selectedId.value
    ? value
    : null;
});
const loading = computed<boolean>(() => loadingLearners.value || (Boolean(selectedId.value) && !page.value && !error.value));

const learnerItems = computed<SelectMenuItem[]>(() =>
  learners.value.map(item => ({ label: item.name, value: item.id })));
const termItems = computed<SelectMenuItem[]>(() =>
  (page.value?.report.periods ?? [])
    .filter(item => item.published)
    .map(item => ({ label: item.name, value: item.id })));
const tabs = computed<TabsItem[]>(() => [
  {
    label: t("family.tabs.results"),
    value: "results",
    slot: "results" as const,
  },
  {
    label: t("family.tabs.attendance"),
    value: "attendance",
    slot: "attendance" as const,
  },
  {
    label: t("family.tabs.schedule"),
    value: "schedule",
    slot: "schedule" as const,
  },
  ...(page.value?.account
    ? [
        {
          label: t("family.tabs.fees"),
          value: "fees",
          slot: "fees" as const,
        },
      ]
    : []),
]);
watch(tabs, (items) => {
  if (!items.some(item => item.value === tab.value)) tab.value = "results";
});

const failure = computed(() => learnersError.value ?? error.value);
function retry() {
  void refreshLearners();
  if (selectedId.value) void refresh();
}
function print() {
  window.print();
}
</script>

<template>
  <div v-auto-animate>
    <AppLoadError
      v-if="failure"
      key="error"
      :title="t('family.loadError')"
      :error="failure"
      @retry="retry"
    />

    <SettingsSkeleton
      v-else-if="loading"
      key="loading"
      :rows="5"
    />

    <UEmpty
      v-else-if="learners.length === 0"
      key="empty"
      variant="naked"
      :title="t('family.empty.title')"
      :description="t('family.empty.description')"
      class="surface py-16"
    />

    <div
      v-else-if="page"
      key="content"
      class="space-y-6"
    >
      <header class="flex flex-wrap items-start justify-between gap-4">
        <div class="flex min-w-0 items-center gap-4">
          <LearnersAvatar
            :learner-id="page.learner.id"
            :name="page.learner.name"
            :version="page.learner.photo_version"
            family
            size="3xl"
          />

          <div class="min-w-0">
            <h2 class="text-xl font-semibold tracking-tight text-highlighted">
              {{ page.learner.name }}
            </h2>

            <p class="text-sm text-muted">
              {{ [page.learner.class_name, page.institution.name, page.learner.admission_number].filter(Boolean).join(" · ") }}
            </p>
          </div>
        </div>

        <USelectMenu
          v-if="learners.length > 1"
          :model-value="page.learner.id"
          :items="learnerItems"
          value-key="value"
          :aria-label="t('family.choose')"
          class="w-56"
          @update:model-value="select(String($event))"
        />
      </header>

      <UTabs
        v-model="tab"
        :items="tabs"
        variant="link"
        class="w-full"
        :ui="{ list: 'border-b border-default', content: 'pt-6' }"
      >
        <template #results>
          <div class="space-y-4">
            <div class="flex flex-wrap justify-between gap-3">
              <USelectMenu
                v-if="termItems.length > 1"
                :model-value="page.report.period?.id"
                :items="termItems"
                value-key="value"
                :loading="status === 'pending'"
                :aria-label="t('family.term')"
                class="w-48"
                @update:model-value="termId = String($event)"
              />

              <UButton
                v-if="page.report.status === 'published'"
                :label="t('common.print')"
                icon="i-lucide-printer"
                color="neutral"
                variant="outline"
                class="ms-auto"
                @click="print"
              />
            </div>

            <AssessmentReportCard
              v-if="page.report.status === 'published'"
              :card="page.report"
              :institution="page.institution"
            />

            <UEmpty
              v-else
              variant="naked"
              :title="t('family.noResults.title')"
              :description="t('family.noResults.description')"
              class="surface py-16"
            />
          </div>
        </template>

        <template #schedule>
          <FamilySchedule
            :key="page.learner.id"
            :learner-id="page.learner.id"
            :institution="page.institution"
          />
        </template>

        <template #attendance>
          <AttendanceLearnerDetails :summary="page.attendance" />
        </template>

        <template #fees>
          <FeesAccountDetails
            v-if="page.account"
            :account="page.account"
          >
            <template #invoice="{ invoice }">
              <UButton
                :to="localePath({ path: '/invoices', query: { learner: page.learner.id, invoice: invoice.id, view: 'family' } })"
                target="_blank"
                icon="i-lucide-file-down"
                color="neutral"
                variant="ghost"
                size="sm"
                :aria-label="t('fees.export.one', { number: invoice.invoice_number })"
              />
            </template>
          </FeesAccountDetails>
        </template>
      </UTabs>
    </div>
  </div>
</template>
