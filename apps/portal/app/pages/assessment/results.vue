<script lang="ts" setup>
import type { ClassGroup, ClassResults, Institution } from "@athena/contracts";
import type { SelectMenuItem, TableColumn } from "@nuxt/ui";
import type { KnownChange } from "~/composables/useOffline";
import { UButton } from "#components";

const { institution } = defineProps<{
  institution: Institution;
}>();

type LearnerRow = ClassResults["learners"][number];

const { t, locale } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const router = useRouter();
const terms = useAcademicTerms();
const { can } = usePermissions();
const { user } = useUserSession();
const confirm = useConfirm();
const { run, pending: acting } = useApiAction();
const save = useSaveRequest();
const { changes, requestsOf } = useOffline();

const periods = useAssessmentPeriods(() => institution);

function queryValue(key: string): string | undefined {
  const value = route.query[key];
  return typeof value === "string" && value
    ? value
    : undefined;
}

const periodId = computed<string | undefined>({
  get: () => queryValue("term") ?? periods.defaultId.value,
  set: value => void router.replace({
    query: { ...route.query, term: value || undefined },
  }),
});
const selected = computed(() => periods.find(periodId.value));
const seesAll = computed<boolean>(() => can("assessment.manage") || can("assessment.view"));

const { data: classData, status: classStatus } = useCachedFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
  key: () => `academic-classes-${institution.id}-all`,
  query: { institution_id: institution.id },
});

const classes = computed<ClassGroup[]>(() =>
  (classData.value?.data ?? [])
    .filter(item =>
      item.academic_year_id === selected.value?.year.id
      && (seesAll.value || item.teachers.some(teacher => teacher.user_id === user.value?.id)))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })));

const classItems = computed<SelectMenuItem[]>(() => classes.value.map(item => ({ label: item.name, value: item.id })));

const classId = computed<string | undefined>({
  get: () => {
    const fromQuery = queryValue("class");
    return classes.value.some(item => item.id === fromQuery)
      ? fromQuery
      : classes.value[0]?.id;
  },
  set: value => void router.replace({
    query: { ...route.query, class: value || undefined },
  }),
});

const { data, status, error, refresh } = useCachedFetch<{ data: ClassResults }>("/api/assessment/results", {
  key: () => `assessment-results-${classId.value}-${periodId.value}`,
  query: { institution_id: institution.id, class_group_id: classId, academic_period_id: periodId },
  immediate: false,
  watch: false,
});

watch([classId, periodId], () => {
  if (classId.value && periodId.value) void refresh();
}, { immediate: true });

const results = computed<ClassResults | null>(() => data.value?.data ?? null);
const loading = computed<boolean>(() =>
  periods.loading.value || (classStatus.value === "pending" && !classData.value) || (status.value === "pending" && !results.value));

const graded = computed<LearnerRow[]>(() => results.value?.learners.filter(learner => learner.average !== null) ?? []);

const stats = computed(() => {
  const current = results.value;
  const averages = graded.value.map(learner => learner.average!);
  const classAverage = averages.length === 0
    ? null
    : averages.reduce((sum, value) => sum + value, 0) / averages.length;
  return [
    {
      key: "learners",
      label: t("assessment.results.stats.learners"),
      value: t("assessment.results.stats.learnersValue", { graded: graded.value.length, total: current?.learners.length ?? 0 }),
      icon: "i-lucide-users-round",
      color: "text-primary",
    },
    {
      key: "subjects",
      label: terms.value.courses,
      value: formatScore(current?.subjects.length ?? 0, locale.value, 0),
      icon: "i-lucide-book-open",
      color: "text-info",
    },
    {
      key: "average",
      label: t("assessment.results.stats.average"),
      value: classAverage === null
        ? "—"
        : formatScore(classAverage, locale.value),
      icon: "i-lucide-gauge",
      color: "text-warning",
    },
    {
      key: "best",
      label: t("assessment.results.stats.best"),
      value: averages.length === 0
        ? "—"
        : formatScore(Math.max(...averages), locale.value),
      icon: "i-lucide-trophy",
      color: "text-success",
    },
  ];
});

function subjectOf(row: LearnerRow, courseId: string) {
  return row.subjects.find(subject => subject.course_id === courseId);
}

const columns = computed<TableColumn<LearnerRow>[]>(() => [
  {
    id: "learner",
    accessorFn: learnerDisplayName,
    header: createSortableHeader(t("assessment.results.columns.learner"), UButton, { size: "sm" }),
  },
  ...(results.value?.subjects ?? []).map(subject => ({
    id: `subject-${subject.course_id}`,
    header: subject.code,
    meta: {
      class: { th: "text-end", td: "text-end" },
    },
  })),
  {
    id: "average",
    accessorFn: row => row.average ?? -1,
    header: createSortableHeader(t("assessment.results.columns.average"), UButton, { size: "sm" }),
    meta: {
      class: { th: "text-end", td: "text-end" },
    },
  },
  ...(results.value?.show_positions
    ? [
        {
          id: "position",
          header: t("assessment.results.columns.position"),
          meta: {
            class: { th: "text-end", td: "text-end" },
          },
        },
      ]
    : []),
  { id: "report", header: "" },
]);

function reportLink(learnerId: string) {
  return localePath({
    path: `/assessment/report/${learnerId}`,
    query: { term: periodId.value, class: classId.value },
  });
}

const printLink = computed(() => localePath({
  path: "/report-cards",
  query: { school: institution.id, class: classId.value, term: periodId.value },
}));

const bulkPublishOpen = ref<boolean>(false);

const publishing = ref<boolean>(false);
/** Marks of this class that wait on this device. They have to count, so they are sent first. */
const unsentMarks = computed<string[]>(() => (changes.value as KnownChange[]).flatMap((change) => {
  const className = change.kind === "marks"
    ? change.payload.class_name
    : change.kind === "assessment"
      ? change.payload.assessment.class_name
      : null;
  return className !== null && className === results.value?.class_name && changeSchool(change) === institution.id
    ? [`${change.kind}:${change.target}`]
    : [];
}));
const unsentPublish = computed(() =>
  requestsOf(["results"]).find(change => change.target === `${classId.value}:${periodId.value}`) ?? null);
watch(unsentPublish, (now, before) => {
  if (before && !now) void refresh();
});

async function publish() {
  const current = results.value;
  if (!current) return;
  const ok = await confirm({
    icon: "i-lucide-send",
    title: t("assessment.results.publishTitle"),
    description: current.draft_assessments > 0
      ? t("assessment.results.publishWithDrafts", { count: current.draft_assessments }, current.draft_assessments)
      : t("assessment.results.publishDescription", { class: current.class_name, term: current.period.name }),
    confirmLabel: t("assessment.results.publish"),
  });
  if (!ok) return;
  publishing.value = true;
  const saved = await save.run<{ data: ClassResults }>(`${current.class_group_id}:${current.period.id}`, {
    action: "results",
    method: "POST",
    path: "/api/assessment/results/publish",
    body: { institution_id: institution.id, class_group_id: current.class_group_id, academic_period_id: current.period.id },
    institution_id: institution.id,
    name: current.class_name,
    detail: current.period.name,
    open: `/assessment/results?term=${current.period.id}&class=${current.class_group_id}`,
    needs: unsentMarks.value,
  });
  publishing.value = false;
  if (saved?.state === "sent" && saved.result) data.value = saved.result;
}

async function reopen() {
  const current = results.value;
  if (!current) return;
  const ok = await confirm({
    type: "warning",
    title: t("assessment.results.reopenTitle"),
    description: t("assessment.results.reopenDescription"),
    confirmLabel: t("assessment.results.reopen"),
  });
  if (!ok) return;
  const result = await run(() => $fetch<{ data: ClassResults }>("/api/assessment/results/reopen", {
    method: "POST",
    body: { institution_id: institution.id, class_group_id: current.class_group_id, academic_period_id: current.period.id },
  }));
  if (result) data.value = result;
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="grid w-full gap-3 sm:w-auto sm:grid-cols-2">
        <USelectMenu
          v-model="periodId"
          :items="periods.items.value"
          value-key="value"
          :aria-label="t('assessment.list.term')"
          icon="i-lucide-calendar-range"
          class="w-full sm:w-56"
        />

        <USelectMenu
          v-model="classId"
          :items="classItems"
          value-key="value"
          :aria-label="terms.class"
          :placeholder="terms.class"
          class="w-full sm:w-56"
        />
      </div>

      <div
        v-if="results"
        class="flex flex-wrap gap-2"
      >
        <UButton
          v-if="can('assessment.manage') && classes.length > 1"
          :label="t('assessment.bulkPublish.action')"
          icon="i-lucide-list-checks"
          color="neutral"
          variant="outline"
          @click="bulkPublishOpen = true"
        />

        <UButton
          v-if="graded.length > 0 && (results.status === 'published' || can('assessment.manage'))"
          :label="t('assessment.printAll.action')"
          :to="printLink"
          target="_blank"
          icon="i-lucide-printer"
          color="neutral"
          variant="outline"
        />

        <UButton
          v-if="results.can_publish && results.status === 'draft'"
          :label="t('assessment.results.publish')"
          icon="i-lucide-send"
          :loading="publishing"
          :disabled="graded.length === 0 || unsentPublish?.state === 'waiting'"
          @click="publish"
        />

        <template v-else-if="results.can_publish">
          <UButton
            :label="t('assessment.results.republish')"
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="outline"
            :loading="publishing"
            :disabled="unsentPublish?.state === 'waiting'"
            @click="publish"
          />

          <UButton
            :label="t('assessment.results.reopen')"
            icon="i-lucide-lock-open"
            color="neutral"
            variant="ghost"
            :loading="acting"
            @click="reopen"
          />
        </template>
      </div>
    </div>

    <UAlert
      v-if="unsentPublish"
      :color="unsentPublish.state === 'refused' ? 'error' : 'info'"
      variant="subtle"
      :icon="unsentPublish.state === 'refused' ? 'i-lucide-circle-alert' : 'i-lucide-hard-drive-download'"
      :title="unsentPublish.problem?.title ?? t('assessment.results.publishWaiting.title')"
      :description="unsentPublish.problem?.description ?? t('assessment.results.publishWaiting.description')"
    />

    <AssessmentBulkPublishForm
      v-if="periodId"
      v-model:open="bulkPublishOpen"
      :institution="institution"
      :classes="classes"
      :period-id="periodId"
      @saved="refresh()"
    />

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="5"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('assessment.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="!selected || classes.length === 0"
        key="no-class"
        icon="i-lucide-bar-chart-3"
        :title="t('assessment.results.noClass.title', { classes: terms.classes.toLowerCase() })"
        :description="t('assessment.results.noClass.description')"
        class="surface py-16"
      />

      <div
        v-else-if="results"
        key="content"
        class="space-y-6"
      >
        <div class="flex flex-wrap items-center gap-3">
          <UBadge
            :label="t(`assessment.results.status.${results.status}`)"
            :color="results.status === 'published' ? 'success' : 'warning'"
            variant="subtle"
          />

          <p class="text-sm text-muted">
            <template v-if="results.published_at">
              {{ t("assessment.results.publishedAt", { when: formatRelativeTime(results.published_at, locale) }) }} ·
            </template>
            {{ results.scheme ? t("assessment.results.scheme", { name: results.scheme.name }) : t("assessment.results.noScheme") }}
          </p>
        </div>

        <UAlert
          v-if="results.status === 'draft' && results.draft_assessments > 0"
          color="info"
          variant="subtle"
          icon="i-lucide-info"
          :title="t('assessment.results.draftAssessments', { count: results.draft_assessments }, results.draft_assessments)"
        />

        <dl class="surface grid grid-cols-2 overflow-hidden rounded-xl lg:grid-cols-4 lg:divide-x lg:divide-default">
          <div
            v-for="(stat, index) in stats"
            :key="stat.key"
            class="animate-rise space-y-1 p-5"
            :style="{ '--delay': index }"
          >
            <dt class="flex items-center gap-2 text-sm text-muted">
              <UIcon
                :name="stat.icon"
                class="size-4"
                :class="[stat.color]"
              />
              {{ stat.label }}
            </dt>

            <dd class="text-2xl font-semibold tracking-tight text-highlighted tabular-nums">
              {{ stat.value }}
            </dd>
          </div>
        </dl>

        <AppEmpty
          v-if="results.subjects.length === 0"
          icon="i-lucide-bar-chart-3"
          :title="t('assessment.results.empty.title')"
          :description="t('assessment.results.empty.description')"
          class="surface py-16"
        />

        <template v-else>
          <section class="space-y-3">
            <h3 class="font-semibold tracking-tight text-highlighted">
              {{ t("assessment.results.subjectSummary") }}
            </h3>

            <ul class="surface divide-y divide-default rounded-xl">
              <li
                v-for="subject in results.subjects"
                :key="subject.course_id"
                class="grid items-center gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_12rem_repeat(3,5rem)] sm:px-5"
              >
                <div class="min-w-0">
                  <p class="truncate font-medium text-highlighted">
                    {{ subject.name }}
                  </p>

                  <p class="text-sm text-muted">
                    {{ t("assessment.results.subjectMeta", { assessments: subject.assessments, graded: subject.graded }) }}
                  </p>
                </div>

                <UProgress
                  :model-value="subject.average ?? 0"
                  :max="100"
                  size="sm"
                />

                <div class="grid grid-cols-3 gap-2 sm:contents">
                  <div
                    v-for="key in (['average', 'highest', 'lowest'] as const)"
                    :key="key"
                    class="text-sm sm:text-end"
                  >
                    <p class="text-xs text-muted sm:text-sm">
                      {{ t(`assessment.sheet.${key}`) }}
                    </p>

                    <p class="font-medium text-highlighted tabular-nums">
                      {{ formatScore(subject[key], locale) }}
                    </p>
                  </div>
                </div>
              </li>
            </ul>
          </section>

          <section class="space-y-3">
            <h3 class="font-semibold tracking-tight text-highlighted">
              {{ t("assessment.results.learnerResults") }}
            </h3>

            <AppDataTable
              :data="results.learners"
              :columns="columns"
              wide
              @select="(_: Event, row: { original: LearnerRow }) => navigateTo(reportLink(row.original.learner_id))"
            >
              <template #mobile-card="{ row }">
                <div class="space-y-2.5">
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                      <p class="truncate font-medium text-highlighted">
                        {{ learnerDisplayName(row.original) }}
                      </p>

                      <p class="text-xs text-muted">
                        {{ row.original.admission_number }}
                      </p>
                    </div>

                    <UButton
                      :label="t('assessment.results.reportCard')"
                      :to="reportLink(row.original.learner_id)"
                      icon="i-lucide-file-text"
                      color="neutral"
                      variant="ghost"
                      size="xs"
                      class="shrink-0"
                    />
                  </div>

                  <dl class="flex flex-wrap gap-x-5 gap-y-1 text-xs">
                    <div class="flex items-baseline gap-1.5">
                      <dt class="text-muted">
                        {{ t("assessment.results.average") }}
                      </dt>

                      <dd class="text-sm font-semibold text-highlighted tabular-nums">
                        {{ formatScore(row.original.average, locale) }}
                      </dd>
                    </div>

                    <div
                      v-if="results.show_positions"
                      class="flex items-baseline gap-1.5"
                    >
                      <dt class="text-muted">
                        {{ t("assessment.results.position") }}
                      </dt>

                      <dd class="text-sm font-medium text-highlighted tabular-nums">
                        {{ row.original.position ?? "—" }}
                      </dd>
                    </div>
                  </dl>

                  <div class="flex flex-wrap gap-1.5">
                    <span
                      v-for="subject in results.subjects"
                      :key="subject.course_id"
                      class="inline-flex items-center gap-1 rounded-md border border-default bg-muted/40 px-2 py-0.5 text-xs tabular-nums"
                    >
                      <span class="max-w-28 truncate text-muted">{{ subject.name }}</span>

                      <template v-if="subjectOf(row.original, subject.course_id)">
                        <span class="font-medium text-highlighted">{{ formatScore(subjectOf(row.original, subject.course_id)!.total, locale) }}</span>

                        <span
                          v-if="subjectOf(row.original, subject.course_id)!.grade"
                          class="font-semibold"
                          :class="gradeTextClass(subjectOf(row.original, subject.course_id)!.is_pass)"
                        >{{ subjectOf(row.original, subject.course_id)!.grade }}</span>
                      </template>

                      <span
                        v-else
                        class="text-dimmed"
                      >—</span>
                    </span>
                  </div>
                </div>
              </template>

              <template #learner-cell="{ row }">
                <div class="min-w-40">
                  <p class="font-medium text-highlighted">
                    {{ learnerDisplayName(row.original) }}
                  </p>

                  <p class="text-sm text-muted">
                    {{ row.original.admission_number }}
                  </p>
                </div>
              </template>

              <template
                v-for="subject in results.subjects"
                :key="subject.course_id"
                #[`subject-${subject.course_id}-cell`]="{ row }"
              >
                <span
                  v-if="subjectOf(row.original, subject.course_id)"
                  class="tabular-nums"
                >
                  <span class="text-highlighted">{{ formatScore(subjectOf(row.original, subject.course_id)!.total, locale) }}</span>

                  <span
                    v-if="subjectOf(row.original, subject.course_id)!.grade"
                    class="ms-1.5 font-semibold"
                    :class="gradeTextClass(subjectOf(row.original, subject.course_id)!.is_pass)"
                  >{{ subjectOf(row.original, subject.course_id)!.grade }}</span>
                </span>

                <span
                  v-else
                  class="text-dimmed"
                >—</span>
              </template>

              <template #average-cell="{ row }">
                <span class="font-semibold text-highlighted tabular-nums">{{ formatScore(row.original.average, locale) }}</span>
              </template>

              <template #position-cell="{ row }">
                <span class="tabular-nums">{{ row.original.position ?? "—" }}</span>
              </template>

              <template #report-cell="{ row }">
                <div class="flex justify-end">
                  <UButton
                    :label="t('assessment.results.reportCard')"
                    :to="reportLink(row.original.learner_id)"
                    icon="i-lucide-file-text"
                    color="neutral"
                    variant="ghost"
                    size="sm"
                  />
                </div>
              </template>
            </AppDataTable>
          </section>
        </template>
      </div>
    </div>
  </div>
</template>
