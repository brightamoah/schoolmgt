<script lang="ts" setup>
import type {
  AssessmentSetup,
  AssessmentSummary,
  ClassGroup,
  Course,
  Institution,
} from "@athena/contracts";
import type { SelectMenuItem, TableColumn } from "@nuxt/ui";
import { UButton } from "#components";

const { institution } = defineProps<{
  institution: Institution;
}>();

const { t, locale } = useI18n();
const optimistic = useOptimistic();
const localePath = useLocalePath();
const route = useRoute();
const router = useRouter();
const terms = useAcademicTerms();
const { can } = usePermissions();
const { user } = useUserSession();
const confirm = useConfirm();

const periods = useAssessmentPeriods(() => institution);

/** Filters live in the URL so the mark sheet's back link lands on the same list. */
function queryValue(key: string): string | undefined {
  const value = route.query[key];
  return typeof value === "string" && value
    ? value
    : undefined;
}

function setQuery(key: string, value: string | undefined) {
  void router.replace({
    query: { ...route.query, [key]: value || undefined },
  });
}

const periodId = computed<string | undefined>({
  get: () => queryValue("term") ?? periods.defaultId.value,
  set: value => setQuery("term", value),
});
const classFilter = computed<string | undefined>({
  get: () => queryValue("class"),
  set: value => setQuery("class", value),
});
const courseFilter = computed<string | undefined>({
  get: () => queryValue("subject"),
  set: value => setQuery("subject", value),
});

const selected = computed(() => periods.find(periodId.value));

const seesAll = computed<boolean>(() => can("assessment.manage") || can("assessment.view"));
const canCreate = computed<boolean>(() => can("assessment.manage") || can("assessment.enter"));

const { data: classData } = useFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
  method: "GET",
  key: () => `academic-classes-${institution.id}-all`,
  query: { institution_id: institution.id },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const { data: courseData } = useFetch<{ data: Course[] }>("/api/academics/courses", {
  method: "GET",
  key: () => `academic-courses-${institution.id}`,
  query: { institution_id: institution.id },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const { data: setupData } = useFetch<{ data: AssessmentSetup }>("/api/assessment/setup", {
  method: "GET",
  key: () => `assessment-setup-${institution.id}`,
  query: { institution_id: institution.id },
  lazy: true,
  getCachedData: getCachedFetchData,
});

function teachesClass(item: ClassGroup): boolean {
  return item.teachers.some(teacher => teacher.user_id === user.value?.id);
}

function teaches(item: ClassGroup): boolean {
  return teachesClass(item) || item.subject_teachers.some(teacher => teacher.user_id === user.value?.id);
}

/** Null means every subject; subject teachers add work only for the subjects they teach. */
function writableCourseIds(item: ClassGroup): string[] | null {
  if (can("assessment.manage") || teachesClass(item)) return null;
  return item.subject_teachers
    .filter(teacher => teacher.user_id === user.value?.id)
    .map(teacher => teacher.course_id);
}

/** Classes of the term's year; teachers see only theirs. */
const classes = computed<ClassGroup[]>(() =>
  (classData.value?.data ?? [])
    .filter(item =>
      item.academic_year_id === selected.value?.year.id
      && item.status === "active"
      && (seesAll.value || teaches(item)))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })));

/** Classes the user may add work to: all for managers, their own for teachers. */
const writableClasses = computed<ClassGroup[]>(() =>
  can("assessment.manage")
    ? classes.value
    : classes.value.filter(teaches));

const courses = computed<Course[]>(() =>
  (courseData.value?.data ?? [])
    .filter(item => item.status !== "archived")
    .sort((a, b) => a.name.localeCompare(b.name)));

const ALL = "__all__";

const classItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("assessment.list.allClasses", {
      classes: terms.value.classes.toLowerCase(),
    }),
    value: ALL,
  },
  ...classes.value.map(item => ({ label: item.name, value: item.id })),
]);
const courseItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("assessment.list.allCourses", {
      courses: terms.value.courses.toLowerCase(),
    }),
    value: ALL,
  },
  ...courses.value.map(item => ({ label: item.name, value: item.id })),
]);

const { data, status, error, refresh } = useFetch<{ data: AssessmentSummary[] }>("/api/assessment/assessments", {
  method: "GET",
  key: () => `assessments-${institution.id}-${periodId.value}-${classFilter.value ?? "all"}-${courseFilter.value ?? "all"}`,
  query: {
    institution_id: institution.id,
    academic_period_id: periodId,
    class_group_id: classFilter,
    course_id: courseFilter,
  },
  lazy: true,
  getCachedData: getCachedFetchData,
  immediate: false,
  watch: false,
});

watch([periodId, classFilter, courseFilter], () => {
  if (periodId.value) void refresh();
}, { immediate: true });

const assessments = computed<AssessmentSummary[]>(() => data.value?.data ?? []);
const loading = computed<boolean>(() =>
  periods.loading.value || (status.value === "pending" && !data.value));

const stats = computed(() => {
  const list = assessments.value;
  const marked = list.reduce((sum, item) => sum + item.marked, 0);
  const expected = list.reduce((sum, item) => sum + item.roster, 0);
  const averages = list.flatMap(item => item.average_percent === null
    ? []
    : [item.average_percent]);
  return [
    {
      key: "total",
      label: t("assessment.list.stats.total"),
      value: formatScore(list.length, locale.value, 0),
      icon: "i-lucide-notebook-pen",
      color: "text-primary",
    },
    {
      key: "published",
      label: t("assessment.list.stats.published"),
      value: formatScore(list.filter(item => item.status === "published").length, locale.value, 0),
      icon: "i-lucide-badge-check",
      color: "text-success",
    },
    {
      key: "progress",
      label: t("assessment.list.stats.progress"),
      value: expected === 0
        ? "—"
        : `${formatScore((marked / expected) * 100, locale.value, 0)}%`,
      icon: "i-lucide-list-checks",
      color: "text-info",
    },
    {
      key: "average",
      label: t("assessment.list.stats.average"),
      value: averages.length === 0
        ? "—"
        : `${formatScore(averages.reduce((sum, value) => sum + value, 0) / averages.length, locale.value)}%`,
      icon: "i-lucide-gauge",
      color: "text-warning",
    },
  ];
});

const columns = computed<TableColumn<AssessmentSummary>[]>(() => [
  {
    id: "title",
    accessorFn: row => row.title,
    header: createSortableHeader(t("assessment.list.columns.title"), UButton, { size: "sm" }),
  },
  {
    id: "class",
    accessorFn: row => row.class_name,
    header: createSortableHeader(terms.value.class, UButton, { size: "sm" }),
  },
  {
    id: "component",
    accessorFn: row => row.component_name,
    header: createSortableHeader(t("assessment.list.columns.component"), UButton, { size: "sm" }),
  },
  {
    id: "progress",
    accessorFn: row => row.marked / Math.max(row.roster, 1),
    header: createSortableHeader(t("assessment.list.columns.progress"), UButton, { size: "sm" }),
  },
  {
    id: "average",
    accessorFn: row => row.average_percent ?? -1,
    header: createSortableHeader(t("assessment.list.columns.average"), UButton, { size: "sm" }),
  },
  { id: "actions", header: "" },
]);

const formOpen = ref<boolean>(false);
const editing = ref<AssessmentSummary | null>(null);

function openCreate() {
  editing.value = null;
  formOpen.value = true;
}

function openEdit(item: AssessmentSummary) {
  editing.value = item;
  formOpen.value = true;
}

function sheetLink(item: AssessmentSummary) {
  return localePath({ path: `/assessment/${item.id}`, query: route.query });
}

async function onSaved(item: AssessmentSummary) {
  if (!editing.value) await navigateTo(sheetLink(item));
  else await refresh();
}

async function remove(item: AssessmentSummary) {
  const ok = await confirm({
    type: "delete",
    title: t("assessment.list.deleteTitle"),
    description: t("assessment.list.deleteDescription", { title: item.title }),
    confirmLabel: t("common.delete"),
  });
  if (!ok) return;
  await optimistic(
    data,
    shown => ({
      ...shown,
      data: shown.data.filter(entry => entry.id !== item.id),
    }),
    () => $fetch(`/api/assessment/assessments/${item.id}`, {
      method: "DELETE",
      query: { institution_id: institution.id },
    }),
    refresh,
  );
}

function rowActions(item: AssessmentSummary) {
  return [
    [
      {
        label: t("assessment.list.openSheet"),
        icon: "i-lucide-table",
        to: sheetLink(item),
      },
      {
        label: t("common.edit"),
        icon: "i-lucide-pencil",
        onSelect: () => openEdit(item),
      },
    ],
    [
      {
        label: t("common.delete"),
        icon: "i-lucide-trash-2",
        color: "error" as const,
        disabled: item.marked > 0,
        onSelect: () => void remove(item),
      },
    ],
  ];
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="grid w-full gap-3 sm:w-auto sm:grid-cols-3">
        <USelectMenu
          v-model="periodId"
          :items="periods.items.value"
          value-key="value"
          :placeholder="t('assessment.list.term')"
          :aria-label="t('assessment.list.term')"
          icon="i-lucide-calendar-range"
          class="w-full sm:w-52"
        />

        <USelectMenu
          :model-value="classFilter ?? ALL"
          :items="classItems"
          value-key="value"
          :aria-label="terms.class"
          class="w-full sm:w-52"
          @update:model-value="classFilter = $event === ALL ? undefined : ($event as string) || undefined"
        />

        <USelectMenu
          :model-value="courseFilter ?? ALL"
          :items="courseItems"
          value-key="value"
          :aria-label="terms.course"
          class="w-full sm:w-52"
          @update:model-value="courseFilter = $event === ALL ? undefined : ($event as string) || undefined"
        />
      </div>

      <UButton
        v-if="canCreate && selected"
        :label="t('assessment.list.create')"
        icon="i-lucide-plus"
        :disabled="writableClasses.length === 0"
        @click="openCreate"
      />
    </div>

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="4"
      />

      <AppLoadError
        v-else-if="periods.error.value || error"
        key="error"
        :title="messageFromError(error ?? periods.error.value, t('assessment.loadError'))"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="!selected"
        key="no-term"
        icon="i-lucide-calendar-range"
        :title="t('assessment.list.noTerm.title')"
        :description="t('assessment.list.noTerm.description')"
        :actions="can('academics.manage')
          ? [{ label: t('assessment.list.noTerm.action'), to: localePath('/academics'), icon: 'i-lucide-calendar-range' }]
          : []"
        class="surface py-16"
      />

      <div
        v-else
        key="content"
        class="space-y-6"
      >
        <UAlert
          v-if="setupData && setupData.data.components.length === 0"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="t('assessment.list.noStructure.title')"
          :description="t('assessment.list.noStructure.description')"
          :actions="can('assessment.manage')
            ? [{ label: t('assessment.list.noStructure.action'), to: localePath('/settings/assessment'), color: 'warning', variant: 'outline' }]
            : []"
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
          v-if="assessments.length === 0"
          icon="i-lucide-clipboard-list"
          :title="t('assessment.list.empty.title')"
          :description="canCreate ? t('assessment.list.empty.description') : t('assessment.list.empty.readOnly')"
          :actions="canCreate && writableClasses.length > 0
            ? [{ label: t('assessment.list.create'), icon: 'i-lucide-plus', onClick: openCreate }]
            : []"
          class="surface py-16"
        />

        <AppDataTable
          v-else
          :data="assessments"
          :columns="columns"
          @select="(_: Event, row: { original: AssessmentSummary }) => navigateTo(sheetLink(row.original))"
        >
          <template #title-cell="{ row }">
            <ULink
              :to="sheetLink(row.original)"
              class="block min-w-44 space-y-0.5"
            >
              <span class="flex flex-wrap items-center gap-2 font-medium text-highlighted">
                {{ row.original.title }}
                <UBadge
                  :label="t(`assessment.statuses.${row.original.status}`)"
                  :color="row.original.status === 'published' ? 'success' : 'neutral'"
                  variant="subtle"
                  size="sm"
                />
              </span>

              <span class="block text-sm text-muted">
                {{ row.original.course_name }}
                <template v-if="row.original.held_on">
                  · {{ formatDay(row.original.held_on, locale) }}
                </template>
              </span>
            </ULink>
          </template>

          <template #class-cell="{ row }">
            {{ row.original.class_name }}
          </template>

          <template #component-cell="{ row }">
            <span class="flex items-center gap-2 text-sm">
              <UIcon
                :name="componentKindIcon[row.original.component_kind]"
                class="size-4 text-primary"
              />
              {{ row.original.component_name }}
              <span class="text-muted tabular-nums">· /{{ formatScore(row.original.max_score, locale, 2) }}</span>
            </span>
          </template>

          <template #progress-cell="{ row }">
            <div class="w-36 space-y-1">
              <UProgress
                :model-value="row.original.marked"
                :max="Math.max(row.original.roster, 1)"
                size="sm"
                :color="row.original.marked >= row.original.roster && row.original.roster > 0 ? 'success' : 'primary'"
              />

              <p class="text-xs text-muted tabular-nums">
                {{ t("assessment.list.marked", { marked: row.original.marked, total: row.original.roster }) }}
              </p>
            </div>
          </template>

          <template #average-cell="{ row }">
            <span class="font-medium text-highlighted tabular-nums">
              {{ row.original.average_percent === null ? "—" : `${formatScore(row.original.average_percent, locale)}%` }}
            </span>
          </template>

          <template #actions-cell="{ row }">
            <div class="flex justify-end gap-1">
              <UButton
                :label="t('assessment.list.enterMarks')"
                :to="sheetLink(row.original)"
                color="primary"
                variant="soft"
                size="sm"
                trailing-icon="i-lucide-arrow-right"
              />

              <UDropdownMenu
                v-if="canCreate"
                :items="rowActions(row.original)"
              >
                <UButton
                  icon="i-lucide-ellipsis"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  :aria-label="t('common.more')"
                />
              </UDropdownMenu>
            </div>
          </template>
        </AppDataTable>
      </div>
    </div>

    <AssessmentForm
      v-if="selected && setupData"
      v-model:open="formOpen"
      :institution-id="institution.id"
      :period="selected.period"
      :classes="writableClasses"
      :courses="courses"
      :course-ids-for="writableCourseIds"
      :components="setupData.data.components"
      :assessment="editing"
      :initial-class-id="classFilter"
      :initial-course-id="courseFilter"
      @saved="onSaved"
    />
  </div>
</template>
