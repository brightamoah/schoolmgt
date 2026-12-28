<script lang="ts" setup>
import type {
  AcademicYear,
  AcademicYearListResponse,
  ClassGroup,
  ClassRosterResponse,
  EducationLevel,
  MoveYearResponse,
  YearMoveOverview,
} from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import type { YearMoveChoice } from "~/utils/yearMove";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth", "permission"],
  permission: "learners.manage",
  pageTitle: "learners.yearMove.title",
  pageDescription: "learners.yearMove.description",
  pageWidth: "xl",
});

/** The most decisions one request takes; bigger classes go in parts. */
const PART = 300;

const { t, locale } = useI18n();
const localePath = useLocalePath();
const terms = useAcademicTerms();
const confirm = useConfirm();
const { can } = usePermissions();
const { run, pending: copying } = useApiAction();
const { showResult, showError } = useServerToast();
const { current, loading: schoolLoading, error: schoolError, refresh: refreshSchools } = useCurrentInstitution();

const institutionId = computed(() => current.value?.id);
const setup = {
  lazy: true,
  getCachedData: getCachedFetchData,
  immediate: Boolean(institutionId.value),
} as const;
const { data: yearData, status: yearStatus, error: yearError, refresh: refreshYears } = useFetch<AcademicYearListResponse>("/api/academics/years", {
  method: "GET",
  key: () => `academic-years-${institutionId.value}`,
  query: { institution_id: institutionId },
  ...setup,
});
const { data: levelData, status: levelStatus, error: levelError, refresh: refreshLevels } = useFetch<{ data: EducationLevel[] }>("/api/academics/levels", {
  method: "GET",
  key: () => `academic-levels-${institutionId.value}`,
  query: { institution_id: institutionId },
  ...setup,
});
const { data: classData, status: classStatus, error: classError, refresh: refreshClasses } = useFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
  method: "GET",
  key: () => `academic-classes-${institutionId.value}-all`,
  query: { institution_id: institutionId },
  ...setup,
});

useWhenSchoolKnown(institutionId, [refreshYears, refreshLevels, refreshClasses]);

/** Oldest first. */
const years = computed<AcademicYear[]>(() =>
  [
    ...(yearData.value?.data ?? []),
  ].sort((a, b) => a.starts_on.localeCompare(b.starts_on)));
const levels = computed<EducationLevel[]>(() => (levelData.value?.data ?? []).filter(level => level.is_active));

const chosenFrom = ref<string | undefined>();
const chosenTo = ref<string | undefined>();

function openYearsAfter(year: AcademicYear): AcademicYear[] {
  return years.value.filter(item => item.status !== "closed" && item.starts_on > year.starts_on);
}
const fromYears = computed<AcademicYear[]>(() => years.value.filter(year => openYearsAfter(year).length > 0));
/** Usually the active year; once the next one has started, the year before it. */
const fromYear = computed<AcademicYear | undefined>(() =>
  fromYears.value.find(year => year.id === chosenFrom.value)
  ?? fromYears.value.find(year => year.status === "active")
  ?? fromYears.value.at(-1));
const toYears = computed<AcademicYear[]>(() => fromYear.value
  ? openYearsAfter(fromYear.value)
  : []);
const toYear = computed<AcademicYear | undefined>(() =>
  toYears.value.find(year => year.id === chosenTo.value) ?? toYears.value[0]);

function yearItems(list: AcademicYear[]): SelectMenuItem[] {
  return list.map(year => ({ label: year.name, value: year.id }));
}
const fromId = computed<string | undefined>({
  get: () => fromYear.value?.id,
  set: (value) => {
    chosenFrom.value = value;
  },
});
const toId = computed<string | undefined>({
  get: () => toYear.value?.id,
  set: (value) => {
    chosenTo.value = value;
  },
});

const { data: overviewData, status: overviewStatus, error: overviewError, refresh: refreshOverview } = useFetch<{ data: YearMoveOverview }>("/api/learners/year-move", {
  method: "GET",
  key: () => `year-move-${institutionId.value}-${fromId.value}-${toId.value}`,
  query: { institution_id: institutionId, from_year_id: fromId, to_year_id: toId },
  lazy: true,
  immediate: false,
  watch: false,
});
watch([institutionId, fromId, toId], () => {
  if (institutionId.value && fromId.value && toId.value) void refreshOverview();
}, { immediate: true });

const overview = computed<YearMoveOverview | null>(() => overviewData.value?.data ?? null);
const loadError = computed(() =>
  schoolError.value || yearError.value || levelError.value || classError.value || overviewError.value);
const loading = computed<boolean>(() =>
  schoolLoading.value
  || (Boolean(current.value) && [yearStatus, levelStatus, classStatus].some(item => item.value === "pending" || item.value === "idle"))
  || (Boolean(toId.value) && !overview.value && overviewStatus.value !== "error"));

function retry() {
  void refreshSchools();
  void refreshYears();
  void refreshLevels();
  void refreshClasses();
  if (toId.value) void refreshOverview();
}

const levelOrder = computed(() => new Map(levels.value.map((level, index) => [level.id, index])));
function classesOf(yearId: string | undefined): ClassGroup[] {
  const order = (item: ClassGroup) => levelOrder.value.get(item.level_id ?? "") ?? levels.value.length;
  return (classData.value?.data ?? [])
    .filter(item => item.academic_year_id === yearId)
    .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name, undefined, { numeric: true }));
}
const targets = computed<ClassGroup[]>(() => classesOf(toId.value).filter(item => item.status === "active"));
const enrolled = computed(() => new Map(overview.value?.targets.map(item => [item.class_group_id, item.enrolled])));

// ── Choices ────────────────────────────────────────────────────────────────────────────────────

const chosen = ref<Record<string, YearMoveChoice>>({});
const exceptions = ref<Record<string, Record<string, YearMoveChoice>>>({});
const problems = ref<Record<string, string>>({});
const overrideCapacity = ref<boolean>(false);
const someFull = ref<boolean>(false);
const moving = ref<string | null>(null);
const progress = ref<{ done: number; total: number } | null>(null);
const reviewing = ref<ClassGroup | null>(null);
const reviewOpen = ref<boolean>(false);

watch([institutionId, fromId, toId], () => {
  chosen.value = {};
  exceptions.value = {};
  problems.value = {};
  overrideCapacity.value = false;
  someFull.value = false;
});

const rows = computed(() => {
  const counts = new Map(overview.value?.classes.map(item => [item.class_group_id, item]));
  return classesOf(fromId.value).flatMap((classGroup) => {
    const count = counts.get(classGroup.id);
    if (!count) return [];
    return [
      {
        classGroup,
        count,
        choice: chosen.value[classGroup.id] ?? suggestMove(classGroup, levels.value, targets.value),
        exceptions: Object.keys(exceptions.value[classGroup.id] ?? {}).length,
      },
    ];
  });
});
type MoveRow = (typeof rows.value)[number];

const waiting = computed<MoveRow[]>(() => rows.value.filter(row => row.count.remaining > 0));
const decided = computed<MoveRow[]>(() => waiting.value.filter(row => row.choice));

const choiceItems = computed<SelectMenuItem[][]>(() => [
  targets.value.map((item) => {
    const count = enrolled.value.get(item.id) ?? 0;
    return {
      label: item.name,
      description: item.capacity
        ? t("learners.roster.countOf", { count, capacity: item.capacity })
        : t("learners.roster.count", { count }, count),
      value: `promoted:${item.id}`,
    };
  }),
  [
    {
      label: t("learners.yearMove.choices.graduated"),
      value: "graduated",
    },
  ],
].filter(group => group.length > 0));

function choiceLabel(choice: YearMoveChoice | undefined): string {
  if (!choice) return t("learners.yearMove.choices.none");
  if (choice === "graduated") return t("learners.yearMove.choices.graduated");
  return targets.value.find(item => item.id === choice.split(":")[1])?.name ?? t("learners.yearMove.choices.none");
}

function review(classGroup: ClassGroup) {
  reviewing.value = classGroup;
  reviewOpen.value = true;
}

function movedText({ count }: MoveRow): string {
  return (["promoted", "repeated", "graduated"] as const)
    .filter(key => count[key] > 0)
    .map(key => t(`learners.yearMove.moved.${key}`, { count: count[key] }, count[key]))
    .join(" · ");
}

// ── Moving ─────────────────────────────────────────────────────────────────────────────────────

/** Moves one class; returns the server's answer, `null` when nobody was decided, and throws when it fails. */
async function moveClass(row: MoveRow): Promise<MoveYearResponse | null> {
  const { classGroup, choice } = row;
  // The list is read again just before moving, so someone who joined or left is not missed.
  const roster = await $fetch<ClassRosterResponse>("/api/learners/roster", {
    query: { institution_id: institutionId.value, class_group_id: classGroup.id },
  });
  const decisions = moveDecisions(
    roster.data.learners.map(learner => learner.learner_id),
    choice,
    exceptions.value[classGroup.id] ?? {},
  );
  let answer: MoveYearResponse | null = null;
  for (let start = 0; start < decisions.length; start += PART) {
    answer = await $fetch<MoveYearResponse>("/api/learners/year-move", {
      method: "POST",
      body: {
        institution_id: institutionId.value,
        class_group_id: classGroup.id,
        to_year_id: toId.value,
        decisions: decisions.slice(start, start + PART),
        override_capacity: overrideCapacity.value,
      },
    });
  }
  const { [classGroup.id]: _, ...others } = exceptions.value;
  exceptions.value = others;
  return answer;
}

function noteFailure(row: MoveRow, error: unknown) {
  const code = (error as { data?: { statusText?: unknown } } | null)?.data?.statusText;
  if (code === "CLASS_FULL") someFull.value = true;
  problems.value = {
    ...problems.value,
    [row.classGroup.id]: messageFromError(error, t("learners.saveError")),
  };
}

async function moveOne(row: MoveRow) {
  const confirmed = await confirm({
    icon: "i-lucide-arrow-up-right",
    title: t("learners.yearMove.confirm.one", { name: row.classGroup.name }),
    description: t("learners.yearMove.confirm.description", { year: toYear.value?.name }),
    details: [
      {
        label: t("learners.yearMove.goesTo"),
        value: choiceLabel(row.choice),
      },
      {
        label: t("learners.yearMove.learners"),
        value: String(row.count.remaining),
      },
      ...(row.exceptions > 0
        ? [
            {
              label: t("learners.yearMove.different"),
              value: String(row.exceptions),
            },
          ]
        : []),
    ],
    confirmLabel: t("learners.yearMove.move"),
  });
  if (!confirmed) return;

  moving.value = row.classGroup.id;
  problems.value = {};
  try {
    showResult(await moveClass(row));
  }
  catch (error) {
    noteFailure(row, error);
    showError(error);
  }
  await refreshOverview();
  moving.value = null;
}

async function moveAll() {
  const list = decided.value;
  const confirmed = await confirm({
    icon: "i-lucide-arrow-up-right",
    title: t("learners.yearMove.confirm.all", { count: list.length }, list.length),
    description: t("learners.yearMove.confirm.description", { year: toYear.value?.name }),
    details: [
      {
        label: t("learners.yearMove.learners"),
        value: String(list.reduce((sum, row) => sum + row.count.remaining, 0)),
      },
      {
        label: t("learners.yearMove.graduating"),
        value: list.filter(row => row.choice === "graduated").map(row => row.classGroup.name).join(", ")
          || t("common.none"),
      },
      {
        label: t("learners.yearMove.undecided"),
        value: String(waiting.value.length - list.length),
      },
    ],
    confirmLabel: t("learners.yearMove.move"),
  });
  if (!confirmed) return;

  problems.value = {};
  progress.value = { done: 0, total: list.length };
  // One class after the other: a class that cannot move does not hold up the rest.
  for (const row of list) {
    moving.value = row.classGroup.id;
    try {
      await moveClass(row);
    }
    catch (error) {
      noteFailure(row, error);
    }
    progress.value = { done: progress.value.done + 1, total: list.length };
  }
  await refreshOverview();
  moving.value = null;
  progress.value = null;
}

async function copyClasses() {
  const result = await run(() => $fetch<{ data: ClassGroup[] }>("/api/academics/classes/copy", {
    method: "POST",
    body: { institution_id: institutionId.value, from_year_id: fromId.value, to_year_id: toId.value },
  }));
  if (result) await refreshClasses();
}

useUnsavedChanges(() =>
  moving.value !== null || Object.values(exceptions.value).some(items => Object.keys(items).length > 0));
</script>

<template>
  <div class="space-y-6">
    <LearnersSectionTabs />

    <div class="flex flex-wrap items-end justify-between gap-3">
      <div
        v-if="fromYear"
        class="flex flex-wrap items-end gap-3"
      >
        <UFormField :label="t('learners.yearMove.from')">
          <USelectMenu
            v-model="fromId"
            :items="yearItems(fromYears)"
            value-key="value"
            :disabled="moving !== null"
            class="w-full sm:w-48"
          />
        </UFormField>

        <UIcon
          name="i-lucide-arrow-right"
          class="mb-2 hidden size-5 text-dimmed sm:block"
        />

        <UFormField :label="t('learners.yearMove.to')">
          <USelectMenu
            v-model="toId"
            :items="yearItems(toYears)"
            value-key="value"
            :disabled="moving !== null"
            class="w-full sm:w-48"
          />
        </UFormField>
      </div>

      <div class="ms-auto flex flex-wrap items-center gap-3">
        <UButton
          v-if="waiting.length > 0 && targets.length > 0"
          :label="t('learners.yearMove.moveAll', { count: decided.length }, decided.length)"
          icon="i-lucide-arrow-up-right"
          :disabled="!overview?.ready || decided.length === 0 || moving !== null"
          @click="moveAll"
        />
      </div>
    </div>

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading && !loadError"
        key="loading"
        :rows="5"
      />

      <AppLoadError
        v-else-if="loadError"
        key="error"
        :title="t('learners.yearMove.loadError')"
        :error="loadError"
        @retry="retry"
      />

      <AppEmpty
        v-else-if="!current"
        key="no-school"
        icon="i-lucide-school"
        :title="t('academics.noSchool.title')"
        :description="t('academics.noSchool.description')"
        class="surface py-16"
      />

      <AppEmpty
        v-else-if="!fromYear || !toYear"
        key="no-year"
        icon="i-lucide-calendar-range"
        :title="t('learners.yearMove.noYear.title')"
        :description="t('learners.yearMove.noYear.description')"
        :actions="can('academics.manage')
          ? [{ label: t('learners.yearMove.noYear.action'), to: localePath('/academics'), icon: 'i-lucide-calendar-range' }]
          : []"
        class="surface py-16"
      />

      <AppEmpty
        v-else-if="rows.length === 0"
        key="nobody"
        icon="i-lucide-users-round"
        :title="t('learners.yearMove.nobody.title', { year: fromYear.name })"
        :description="t('learners.yearMove.nobody.description')"
        class="surface py-16"
      />

      <div
        v-else
        key="content"
        v-auto-animate
        class="space-y-4"
      >
        <UAlert
          v-if="overview && !overview.ready"
          color="info"
          variant="subtle"
          icon="i-lucide-calendar-clock"
          :title="t('learners.yearMove.wait.title', { date: formatDay(overview.last_day, locale) })"
          :description="t('learners.yearMove.wait.description')"
        />

        <UAlert
          v-if="targets.length === 0"
          color="warning"
          variant="subtle"
          icon="i-lucide-users-round"
          :title="t('learners.yearMove.noClasses.title', { year: toYear.name })"
          :description="t('learners.yearMove.noClasses.description')"
          :actions="can('academics.manage')
            ? [{ label: t('learners.yearMove.noClasses.action', { year: fromYear.name }), color: 'neutral', variant: 'outline', loading: copying, onClick: copyClasses }]
            : []"
        />

        <div
          v-if="progress"
          class="surface space-y-3 p-5"
        >
          <p class="font-medium text-highlighted">
            {{ t("learners.yearMove.progress", progress) }}
          </p>

          <UProgress
            :model-value="progress.done"
            :max="progress.total"
          />
        </div>

        <USwitch
          v-if="someFull"
          v-model="overrideCapacity"
          :label="t('learners.import.overrideCapacity')"
        />

        <ul class="surface divide-y divide-default">
          <li
            v-for="row in rows"
            :key="row.classGroup.id"
            class="space-y-3 px-4 py-4 sm:px-5"
          >
            <div class="grid items-center gap-3 xl:grid-cols-[minmax(0,1fr)_16rem_auto]">
              <div class="min-w-0">
                <p class="truncate font-medium text-highlighted">
                  {{ row.classGroup.name }}
                </p>

                <p class="text-sm text-muted">
                  {{ [
                    row.count.remaining > 0 ? t("learners.yearMove.toMove", { count: row.count.remaining }, row.count.remaining) : "",
                    movedText(row),
                  ].filter(Boolean).join(" · ") }}
                </p>
              </div>

              <template v-if="row.count.remaining > 0">
                <USelectMenu
                  :model-value="row.choice"
                  :items="choiceItems"
                  value-key="value"
                  :placeholder="t('learners.yearMove.choices.none')"
                  :aria-label="t('learners.yearMove.choiceFor', { name: row.classGroup.name })"
                  :disabled="moving !== null"
                  class="w-full"
                  @update:model-value="chosen = { ...chosen, [row.classGroup.id]: $event as YearMoveChoice }"
                />

                <div class="flex flex-wrap gap-2 xl:justify-end">
                  <UButton
                    :label="row.exceptions > 0
                      ? t('learners.yearMove.exceptions', { count: row.exceptions }, row.exceptions)
                      : t('learners.yearMove.review')"
                    icon="i-lucide-list-checks"
                    color="neutral"
                    variant="ghost"
                    :disabled="moving !== null"
                    @click="review(row.classGroup)"
                  />

                  <UButton
                    :label="t('learners.yearMove.move')"
                    color="neutral"
                    variant="outline"
                    :loading="moving === row.classGroup.id"
                    :disabled="!overview?.ready || moving !== null || (!row.choice && row.exceptions === 0)"
                    @click="moveOne(row)"
                  />
                </div>
              </template>

              <p
                v-else
                class="flex items-center gap-2 text-sm text-toned xl:col-span-2 xl:justify-self-end"
              >
                <UIcon
                  name="i-lucide-circle-check"
                  class="size-4 text-success"
                />
                {{ t("learners.yearMove.finished", { class: terms.class }) }}
              </p>
            </div>

            <UAlert
              v-if="problems[row.classGroup.id]"
              color="error"
              variant="subtle"
              icon="i-lucide-circle-alert"
              :title="problems[row.classGroup.id]"
            />
          </li>
        </ul>
      </div>
    </div>

    <LearnersYearMoveClass
      v-if="reviewing && institutionId"
      :key="reviewing.id"
      v-model:open="reviewOpen"
      :exceptions="exceptions[reviewing.id] ?? {}"
      :institution-id="institutionId"
      :class-group="reviewing"
      :targets="targets"
      :class-choice="choiceLabel(rows.find(row => row.classGroup.id === reviewing?.id)?.choice)"
      @update:exceptions="exceptions = { ...exceptions, [reviewing.id]: $event }"
    />
  </div>
</template>
