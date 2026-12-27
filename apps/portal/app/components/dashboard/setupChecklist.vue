<script lang="ts" setup>
interface SetupStep {
  key: string;
  done: boolean;
  to: string;
}

const { t } = useI18n();
const localePath = useLocalePath();
const terms = useAcademicTerms();
const { can } = usePermissions();
const { institutions, loading: institutionsLoading } = useCurrentInstitution();

const { data: dashboard, loading: dashboardLoading } = useDashboard();
const counts = computed(() => dashboard.value?.school?.academics ?? null);

const steps = computed<SetupStep[]>(() => [
  { key: "school", done: institutions.value.length > 0, to: "/settings/schools" },
  { key: "year", done: (counts.value?.years ?? 0) > 0, to: "/academics" },
  { key: "levels", done: (counts.value?.levels ?? 0) > 0, to: "/academics/levels" },
  { key: "subjects", done: (counts.value?.courses ?? 0) > 0, to: "/academics/subjects" },
  { key: "classes", done: (counts.value?.classes ?? 0) > 0, to: "/academics/classes" },
  // The admin themself counts as one staff member.
  { key: "people", done: (dashboard.value?.people?.staff ?? 0) > 1, to: "/people/invitations" },
  { key: "learners", done: (dashboard.value?.school?.learners?.active ?? 0) > 0, to: "/learners" },
]);

const doneCount = computed<number>(() => steps.value.filter(step => step.done).length);
const nextStep = computed<string | undefined>(() => steps.value.find(step => !step.done)?.key);
const loading = computed<boolean>(() => institutionsLoading.value || dashboardLoading.value);
const complete = computed<boolean>(() => !loading.value && doneCount.value === steps.value.length);
</script>

<template>
  <section
    v-if="!complete"
    class="surface overflow-hidden"
  >
    <header class="flex flex-wrap items-center justify-between gap-3 border-b border-default px-5 py-4">
      <h3 class="text-base font-semibold tracking-tight text-highlighted">
        {{ t("admin.dashboard.setup.title") }}
      </h3>

      <UButton
        v-if="can('settings.manage') || can('academics.manage')"
        :label="t('setup.checklist')"
        icon="i-lucide-file-spreadsheet"
        color="neutral"
        variant="outline"
        size="sm"
        :to="localePath('/setup')"
        class="sm:ms-auto"
      />

      <div class="flex w-full sm:w-40 flex-col gap-1.5">
        <span class="text-xs font-medium text-muted tabular-nums">
          {{ t("admin.dashboard.setup.progress", { done: doneCount, total: steps.length }) }}
        </span>

        <UProgress
          :model-value="loading ? null : doneCount"
          :max="steps.length"
          size="sm"
        />
      </div>
    </header>

    <ol
      v-auto-animate
      class="divide-y divide-default"
    >
      <li
        v-for="(step, index) in steps"
        :key="step.key"
      >
        <NuxtLink
          :to="localePath(step.to)"
          class="group flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-elevated/60 focus-visible:bg-elevated/60 focus-visible:outline-none"
        >
          <UIcon
            :name="step.done ? 'i-lucide-circle-check' : 'i-lucide-circle'"
            class="size-5 shrink-0"
            :class="step.done ? 'text-success' : step.key === nextStep ? 'text-primary' : 'text-dimmed'"
          />

          <div class="min-w-0 flex-1">
            <p
              class="text-sm font-medium"
              :class="step.done ? 'text-muted line-through decoration-dimmed' : 'text-highlighted'"
            >
              <span class="me-1.5 text-dimmed tabular-nums">{{ index + 1 }}.</span>

              <template v-if="step.key === 'levels'">
                {{ t("admin.dashboard.setup.steps.levels.title") }} · {{ terms.levels }}
              </template>

              <template v-else>
                {{ t(`admin.dashboard.setup.steps.${step.key}.title`) }}
              </template>
            </p>

            <p
              v-if="!step.done"
              class="truncate text-xs text-muted"
            >
              {{ t(`admin.dashboard.setup.steps.${step.key}.description`) }}
            </p>
          </div>

          <USkeleton
            v-if="loading && step.key !== 'school'"
            class="h-4 w-12"
          />

          <UIcon
            v-else-if="!step.done"
            name="i-lucide-arrow-right"
            class="size-4 shrink-0 text-dimmed transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
          />
        </NuxtLink>
      </li>
    </ol>
  </section>
</template>
