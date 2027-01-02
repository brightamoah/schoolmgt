<script lang="ts" setup>
import type { Announcement, FamilyPage } from "@athena/contracts";
import type { SelectMenuItem, TabsItem } from "@nuxt/ui";
import { hasModule } from "@athena/contracts";

definePageMeta({
  layout: "dashboard",
  middleware: "auth",
  pageTitle: "family.title",
  pageDescription: "family.description",
  pageWidth: "xl",
});

const { t, locale } = useI18n();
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
const noticesEl = useTemplateRef<HTMLElement>("noticesEl");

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
          icon: "i-lucide-award",
          value: "results",
          slot: "results" as const,
        },
      ]
    : []),
  ...(hasModule(page.value?.institution, "attendance")
    ? [
        {
          label: t("family.tabs.attendance"),
          icon: "i-lucide-calendar-check",
          value: "attendance",
          slot: "attendance" as const,
        },
      ]
    : []),
  {
    label: t("family.tabs.schedule"),
    icon: "i-lucide-calendar-days",
    value: "schedule",
    slot: "schedule" as const,
  },
  ...(page.value?.account
    ? [
        {
          label: t("family.tabs.fees"),
          icon: "i-lucide-wallet",
          value: "fees",
          slot: "fees" as const,
        },
      ]
    : []),
]);
watch(tabs, (items) => {
  if (!items.some(item => item.value === tab.value)) tab.value = String(items[0]?.value ?? "schedule");
});

type QuickStat = {
  key: string;
  label: string;
  value: string;
  hint: string;
  icon: string;
  tone: string;
  action: () => void;
};

const quickStats = computed<QuickStat[]>(() => {
  const current = page.value;
  if (!current) return [];
  const items: QuickStat[] = [];

  if (hasModule(current.institution, "assessment")) {
    const published = current.report.status === "published";
    items.push({
      key: "results",
      label: t("family.tabs.results"),
      value: published && current.report.average !== null
        ? formatScore(current.report.average, locale.value)
        : "—",
      hint: published
        ? (current.report.period?.name ?? t("assessment.report.average"))
        : t("family.summary.pending"),
      icon: "i-lucide-award",
      tone: published ? "text-primary" : "text-muted",
      action: () => (tab.value = "results"),
    });
  }

  if (hasModule(current.institution, "attendance")) {
    const totals = current.attendance.totals;
    items.push({
      key: "attendance",
      label: t("family.tabs.attendance"),
      value: totals.rate !== null
        ? `${totals.rate}%`
        : "—",
      hint: totals.counted > 0
        ? t("assessment.report.attendanceValue", { attended: totals.attended, total: totals.counted })
        : t("family.summary.noRecords"),
      icon: "i-lucide-calendar-check",
      tone: totals.rate !== null && totals.rate < 85
        ? "text-warning"
        : "text-highlighted",
      action: () => (tab.value = "attendance"),
    });
  }

  if (current.account) {
    const owed = current.account.owed_minor;
    items.push({
      key: "fees",
      label: t("family.tabs.fees"),
      value: owed === 0
        ? t("family.summary.settled")
        : formatMoney(owed, current.account.currency, locale.value),
      hint: owed === 0
        ? t("fees.account.owed")
        : current.account.overdue_minor > 0
          ? t("fees.states.overdue")
          : t("fees.account.owed"),
      icon: "i-lucide-wallet",
      tone: current.account.overdue_minor > 0
        ? "text-error"
        : owed === 0
          ? "text-success"
          : "text-highlighted",
      action: () => (tab.value = "fees"),
    });
  }

  if (announcements.value.length > 0) {
    const pinnedCount = announcements.value.filter(item => item.pinned).length;
    items.push({
      key: "announcements",
      label: t("announcements.title"),
      value: String(announcements.value.length),
      hint: pinnedCount > 0
        ? t("family.summary.pinnedCount", { count: pinnedCount })
        : t("family.summary.latestNotices"),
      icon: "i-lucide-megaphone",
      tone: pinnedCount > 0
        ? "text-primary"
        : "text-highlighted",
      action: () => noticesEl.value?.scrollIntoView({ behavior: "smooth", block: "start" }),
    });
  }

  return items;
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
      <section class="surface overflow-hidden">
        <header class="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div class="flex min-w-0 items-center gap-4">
            <LearnersAvatar
              :learner-id="page.learner.id"
              :name="page.learner.name"
              :version="page.learner.photo_version"
              family
              size="3xl"
            />

            <div class="min-w-0 space-y-1">
              <h2 class="truncate text-xl font-semibold tracking-tight text-highlighted sm:text-2xl">
                {{ page.learner.name }}
              </h2>

              <div class="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-muted sm:text-sm">
                <span
                  v-if="page.learner.class_name"
                  class="inline-flex items-center gap-1.5"
                >
                  <UIcon
                    name="i-lucide-users-round"
                    class="size-3.5 shrink-0 text-dimmed"
                  />

                  <span>{{ page.learner.class_name }}</span>
                </span>

                <span class="inline-flex items-center gap-1.5">
                  <UIcon
                    name="i-lucide-school"
                    class="size-3.5 shrink-0 text-dimmed"
                  />

                  <span>{{ page.institution.name }}</span>
                </span>

                <span class="inline-flex items-center gap-1.5 tabular-nums">
                  <UIcon
                    name="i-lucide-hash"
                    class="size-3.5 shrink-0 text-dimmed"
                  />

                  <span>{{ page.learner.admission_number }}</span>
                </span>
              </div>
            </div>
          </div>

          <USelectMenu
            v-if="learners.length > 1"
            :model-value="page.learner.id"
            :items="learnerItems"
            :avatar="chosenAvatar(learnerItems, page.learner.id)"
            value-key="value"
            :aria-label="t('family.choose')"
            class="w-full shrink-0 sm:w-56"
            @update:model-value="select(String($event))"
          />
        </header>

        <div
          v-if="quickStats.length > 0"
          class="grid grid-cols-2 border-t border-default bg-muted/20"
          :class="quickStats.length >= 4 ? 'lg:grid-cols-4' : quickStats.length === 3 ? 'sm:grid-cols-3' : ''"
        >
          <UButton
            v-for="(stat, index) in quickStats"
            :key="stat.key"
            color="neutral"
            variant="ghost"
            class="h-auto min-w-0 flex-col items-start justify-start gap-1 rounded-none px-4 py-3.5 text-left transition-colors hover:bg-muted/40 sm:px-5"
            :class="[
              index % 2 === 1 ? 'border-s border-default' : '',
              index >= 2 ? 'border-t border-default' : '',
              quickStats.length >= 4 && index >= 2 ? 'lg:border-t-0 lg:border-s' : '',
              quickStats.length === 3 && index >= 1 ? 'sm:border-t-0 sm:border-s' : '',
            ]"
            @click="stat.action()"
          >
            <span class="flex w-full items-center justify-between gap-2 text-xs text-muted">
              <span class="truncate">{{ stat.label }}</span>

              <UIcon
                :name="stat.icon"
                class="size-3.5 shrink-0 text-dimmed"
              />
            </span>

            <span
              class="w-full truncate text-base font-semibold tracking-tight tabular-nums sm:text-lg"
              :class="stat.tone"
            >
              {{ stat.value }}
            </span>

            <span class="w-full truncate text-xs text-dimmed">
              {{ stat.hint }}
            </span>
          </UButton>
        </div>
      </section>

      <div
        class="grid min-w-0 items-start gap-6"
        :class="announcements.length > 0 ? 'xl:grid-cols-[minmax(0,1fr)_21rem]' : ''"
      >
        <div class="min-w-0">
          <UTabs
            v-model="tab"
            :items="tabs"
            variant="link"
            class="w-full"
            :ui="{
              list: 'overflow-x-auto overflow-y-hidden [scrollbar-width:none] border-b border-default gap-1',
              trigger: 'shrink-0 px-3 py-2.5 text-sm',
              content: 'pt-5',
            }"
          >
            <template #results>
              <div class="space-y-4">
                <div
                  v-if="termItems.length > 1 || page.report.status === 'published'"
                  class="flex flex-wrap items-center justify-between gap-3"
                >
                  <USelectMenu
                    v-if="termItems.length > 1"
                    :model-value="page.report.period?.id"
                    :items="termItems"
                    value-key="value"
                    :loading="status === 'pending'"
                    :aria-label="t('family.term')"
                    class="w-full sm:w-52"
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
                  family
                />

                <AppEmpty
                  v-else
                  icon="i-lucide-bar-chart-3"
                  :title="t('family.noResults.title')"
                  :description="t('family.noResults.description')"
                  class="surface py-14"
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
              <div class="space-y-6">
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

        <aside
          v-if="announcements.length > 0"
          ref="noticesEl"
          class="min-w-0 xl:sticky xl:top-24"
        >
          <section class="surface overflow-hidden">
            <header class="flex items-center justify-between gap-2 border-b border-default px-4 py-3.5 sm:px-5">
              <div class="flex items-center gap-2">
                <UIcon
                  name="i-lucide-megaphone"
                  class="size-4 shrink-0 text-primary"
                />

                <h3 class="text-sm font-semibold text-highlighted">
                  {{ t("announcements.title") }}
                </h3>
              </div>

              <UBadge
                :label="String(announcements.length)"
                color="neutral"
                variant="subtle"
                size="sm"
              />
            </header>

            <ul class="max-h-[32rem] divide-y divide-default overflow-y-auto">
              <li
                v-for="item in announcements"
                :key="item.id"
                class="p-4 sm:px-5"
              >
                <AnnouncementsCard :announcement="item" />
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  </div>
</template>
