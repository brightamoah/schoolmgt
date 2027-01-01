<script lang="ts" setup>
import type { Announcement, FamilyPage } from "@athena/contracts";
import type { SelectMenuItem, TabsItem } from "@nuxt/ui";
import { hasModule } from "@athena/contracts";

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
const tab = ref<string>(route.query.tab === "attendance"
  ? "attendance"
  : "results");

const { data: news } = useCachedFetch<{ data: Announcement[] }>("/api/family/announcements", {
  key: "family-announcements",
  server: false,
});
const announcements = computed<Announcement[]>(() => news.value?.data ?? []);

function select(id: string) {
  termId.value = undefined;
  void router.replace({
    query: { learner: id },
  });
}

const { data, status, error, refresh } = useCachedFetch<{ data: FamilyPage }>(() => `/api/family/learners/${selectedId.value}`, {
  key: () => `family-${selectedId.value}-${termId.value ?? "latest"}`,
  query: { academic_period_id: termId },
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
  learners.value.map(item => ({
    label: item.name,
    value: item.id,
    avatar: personAvatar(item.id, item.name),
  })));
const termItems = computed<SelectMenuItem[]>(() =>
  (page.value?.report.periods ?? [])
    .filter(item => item.published)
    .map(item => ({ label: item.name, value: item.id })));
const tabs = computed<TabsItem[]>(() => [
  ...(hasModule(page.value?.institution, "assessment")
    ? [
        {
          label: t("family.tabs.results"),
          value: "results",
          slot: "results" as const,
        },
      ]
    : []),
  ...(hasModule(page.value?.institution, "attendance")
    ? [
        {
          label: t("family.tabs.attendance"),
          value: "attendance",
          slot: "attendance" as const,
        },
      ]
    : []),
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
  if (!items.some(item => item.value === tab.value)) tab.value = String(items[0]?.value ?? "schedule");
});

const failure = computed(() => learnersError.value ?? error.value);
function retry() {
  void refreshLearners();
  if (selectedId.value) void refresh();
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

    <AppEmpty
      v-else-if="learners.length === 0"
      key="empty"
      icon="i-lucide-users-round"
      :title="t('family.empty.title')"
      :description="t('family.empty.description')"
      class="surface py-16"
    />

    <div
      v-else-if="page"
      key="content"
      class="space-y-6"
    >
      <section
        v-if="announcements.length > 0"
        class="space-y-3"
      >
        <h2 class="text-base font-semibold text-highlighted">
          {{ t("announcements.title") }}
        </h2>

        <ul class="max-h-96 divide-y divide-default overflow-y-auto surface">
          <li
            v-for="item in announcements"
            :key="item.id"
            class="p-4"
          >
            <AnnouncementsCard :announcement="item" />
          </li>
        </ul>
      </section>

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
          :avatar="chosenAvatar(learnerItems, page.learner.id)"
          value-key="value"
          :aria-label="t('family.choose')"
          class="w-full sm:w-56"
          @update:model-value="select(String($event))"
        />
      </header>

      <UTabs
        v-model="tab"
        :items="tabs"
        variant="link"
        class="w-full"
        :ui="{ list: 'overflow-x-auto overflow-y-hidden [scrollbar-width:none] border-b border-default', trigger: 'shrink-0', content: 'pt-6' }"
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
                class="w-full sm:w-48"
                @update:model-value="termId = String($event)"
              />

              <AppPdfActions
                v-if="page.report.status === 'published'"
                sheets=".report-card"
                :options="REPORT_CARD_PDF"
                :name="[page.learner.name, page.report.period?.name].filter(Boolean).join(' ')"
                class="ms-auto"
              />
            </div>

            <AssessmentReportCard
              v-if="page.report.status === 'published'"
              :card="page.report"
              :institution="page.institution"
            />

            <AppEmpty
              v-else
              icon="i-lucide-bar-chart-3"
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
          <div class="space-y-8">
            <FamilyAbsences
              v-if="page.learner.relationship"
              :key="page.learner.id"
              :learner-id="page.learner.id"
              :institution="page.institution"
            />

            <AttendanceLearnerDetails :summary="page.attendance" />
          </div>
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
