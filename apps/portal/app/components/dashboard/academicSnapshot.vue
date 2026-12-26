<script lang="ts" setup>
const { t } = useI18n();
const localePath = useLocalePath();
const terms = useAcademicTerms();
const { current } = useCurrentInstitution();
const { can } = usePermissions();

const canViewLearners = computed<boolean>(() => can("learners.view"));

const { data: dashboard, loading } = useDashboard();
const summary = computed(() => dashboard.value?.school?.academics ?? null);
const learnerTotals = computed(() => dashboard.value?.school?.learners ?? null);

const counts = computed(() => [
  ...(canViewLearners.value
    ? [
        {
          key: "learners",
          label: t("learners.title"),
          value: learnerTotals.value?.active ?? 0,
          meta: learnerTotals.value
            ? t("admin.dashboard.kpis.learnersEnrolled", { count: learnerTotals.value.enrolled })
            : undefined,
          to: "/learners",
        },
      ]
    : []),
  {
    key: "levels",
    // Some schools call both levels and class groups "Classes"; keep the two apart.
    label: terms.value.levels === terms.value.classes
      ? t("academics.tabs.levels")
      : terms.value.levels,
    value: summary.value?.levels ?? 0,
    meta: undefined,
    to: "/academics/levels",
  },
  {
    key: "courses",
    label: terms.value.courses,
    value: summary.value?.courses ?? 0,
    meta: undefined,
    to: "/academics/subjects",
  },
  {
    key: "classes",
    label: terms.value.classes,
    value: summary.value?.classes ?? 0,
    meta: undefined,
    to: "/academics/classes",
  },
]);
</script>

<template>
  <section
    v-if="current"
    class="surface overflow-hidden"
  >
    <NuxtLink
      :to="localePath('/academics')"
      class="group flex items-start justify-between gap-4 border-b border-default px-5 py-4 transition-colors hover:bg-elevated/60"
    >
      <div class="min-w-0 space-y-1">
        <p class="text-xs font-medium text-muted">
          {{ t("admin.dashboard.academicsTitle") }} · {{ current.name }}
        </p>

        <USkeleton
          v-if="loading"
          class="h-6 w-32"
        />

        <template v-else>
          <p class="text-lg font-semibold tracking-tight text-highlighted">
            {{ summary?.active_year?.name ?? t("admin.dashboard.noActiveYear") }}
          </p>

          <p
            v-if="summary?.active_year?.current_period"
            class="text-sm text-muted"
          >
            {{ t("admin.dashboard.currentPeriod") }}: {{ summary.active_year.current_period }}
          </p>
        </template>
      </div>

      <UIcon
        name="i-lucide-calendar-range"
        class="size-5 shrink-0 text-primary"
      />
    </NuxtLink>

    <dl
      class="grid divide-x divide-default"
      :class="counts.length > 3 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'"
    >
      <NuxtLink
        v-for="item in counts"
        :key="item.key"
        :to="localePath(item.to)"
        class="space-y-1 px-5 py-4 transition-colors hover:bg-elevated/60"
      >
        <dt class="truncate text-xs text-muted">
          {{ item.label }}
        </dt>

        <dd class="text-xl font-semibold tabular-nums tracking-tight text-highlighted">
          <USkeleton
            v-if="loading"
            class="h-6 w-8"
          />

          <template v-else>
            {{ item.value }}
          </template>
        </dd>

        <p
          v-if="item.meta && !loading"
          class="truncate text-[11px] text-dimmed"
        >
          {{ item.meta }}
        </p>
      </NuxtLink>
    </dl>

    <div
      v-if="summary && summary.programmes > 0"
      class="flex items-center justify-between gap-3 border-t border-default px-5 py-3 text-xs text-muted"
    >
      <span>{{ t("academics.tabs.programmes") }}</span>

      <span class="font-medium tabular-nums text-highlighted">
        {{ summary.programmes }}
      </span>
    </div>
  </section>
</template>
