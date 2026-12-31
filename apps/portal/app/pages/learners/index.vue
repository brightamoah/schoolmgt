<script lang="ts" setup>
import type {
  AcademicYear,
  AcademicYearListResponse,
  ClassGroup,
  EducationLevel,
  House,
  HouseListResponse,
  Learner,
  LearnerExportResponse,
  LearnerListItem,
  LearnerListResponse,
  LearnerSexFilter,
  LearnerStatusFilter,
} from "@athena/contracts";
import type { SelectMenuItem, TableColumn } from "@nuxt/ui";
import { LEARNER_EXPORT_LIMIT, learnerSexFilterSchema, learnerStatusFilterSchema, learnerStatusSchema, uuidV7Schema } from "@athena/contracts";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth", "permission"],
  permission: "learners.view",
  pageTitle: "learners.title",
  pageDescription: "learners.description",
  pageWidth: "xl",
});

const { t } = useI18n();
const localePath = useLocalePath();
const terms = useAcademicTerms();
const { current, loading: schoolLoading, error: schoolError, refresh: refreshSchools } = useCurrentInstitution();
const { can } = usePermissions();
const { online, newLearners, withUnsent } = useOffline();

/** Filters use "all" because Reka UI selects cannot hold an empty value. */
const ALL = "all";
const NO_LEVEL = "none";

const canManage = computed<boolean>(() => can("learners.manage"));
const institutionId = computed(() => current.value?.id);

// Charts link here with the learners behind one of their parts.
const { query: asked } = useRoute();
const askedStatus = learnerStatusFilterSchema.safeParse(asked.status);
const askedLevel = uuidV7Schema.safeParse(asked.level);
const askedSex = learnerSexFilterSchema.safeParse(asked.sex);
const statusFilter = ref<LearnerStatusFilter | typeof ALL>(asked.status === ALL
  ? ALL
  : askedStatus.data ?? "active");
const levelFilter = ref<string>(asked.level === NO_LEVEL
  ? NO_LEVEL
  : askedLevel.data ?? ALL);
const sexFilter = ref<LearnerSexFilter | typeof ALL>(askedSex.data ?? ALL);
const classFilter = ref<string>(ALL);
const houseFilter = ref<string>(ALL);
const formOpen = ref<boolean>(false);

/** Kept while moving between pages of the list. */
const selection = ref<Record<string, boolean>>({});
watch(institutionId, (_, previous) => {
  selection.value = {};
  // The first school becoming known is not a change of school.
  if (!previous) return;
  levelFilter.value = ALL;
  classFilter.value = ALL;
  houseFilter.value = ALL;
});
watch(levelFilter, () => {
  classFilter.value = ALL;
});

const { data: yearData, refresh: loadYears } = useCachedFetch<AcademicYearListResponse>("/api/academics/years", {
  key: () => `academic-years-${institutionId.value}`,
  query: { institution_id: institutionId },
  immediate: Boolean(institutionId.value),
});
const { data: levelData, refresh: loadLevels } = useCachedFetch<{ data: EducationLevel[] }>("/api/academics/levels", {
  key: () => `academic-levels-${institutionId.value}`,
  query: { institution_id: institutionId },
  immediate: Boolean(institutionId.value),
});
const { data: classData, refresh: loadClasses } = useCachedFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
  key: () => `academic-classes-${institutionId.value}-all`,
  query: { institution_id: institutionId },
  immediate: Boolean(institutionId.value),
});
const { data: houseData, refresh: loadHouses } = useCachedFetch<HouseListResponse>("/api/learners/houses", {
  key: () => `learner-houses-${institutionId.value}`,
  query: { institution_id: institutionId },
  immediate: Boolean(institutionId.value),
});

const years = computed<AcademicYear[]>(() => yearData.value?.data ?? []);
const levels = computed<EducationLevel[]>(() => levelData.value?.data ?? []);
const allClasses = computed<ClassGroup[]>(() => classData.value?.data ?? []);
const houses = computed<House[]>(() => houseData.value?.data ?? []);

/** Filters and the class column follow the current academic year (else the latest). */
const currentYear = computed<AcademicYear | undefined>(() =>
  years.value.find(year => year.status === "active") ?? years.value[0]);

const yearClasses = computed<ClassGroup[]>(() =>
  allClasses.value.filter(item =>
    item.academic_year_id === currentYear.value?.id
    && (levelFilter.value === ALL || item.level_id === levelFilter.value)));

function filterValue(value: string): string | undefined {
  return value === ALL
    ? undefined
    : value;
}

const listFilters = computed(() => ({
  status: filterValue(statusFilter.value),
  sex: filterValue(sexFilter.value),
  level_id: filterValue(levelFilter.value),
  class_group_id: filterValue(classFilter.value),
  house_id: filterValue(houseFilter.value),
  academic_year_id: levelFilter.value !== ALL || classFilter.value !== ALL
    ? currentYear.value?.id
    : undefined,
}));

const {
  rows,
  total,
  error,
  refresh,
  loading: listLoading,
  updating,
  search,
  term,
  page,
  sorting,
  header,
} = usePagedList<LearnerListResponse>("/api/learners", {
  name: "learners",
  filters: () => ({ institution_id: institutionId.value, ...listFilters.value }),
  searchIn: learner => [
    learner.first_name,
    learner.middle_name,
    learner.last_name,
    learner.preferred_name,
    learner.admission_number,
  ],
  id: learner => learner.id,
  ready: () => Boolean(institutionId.value),
});
const learners = computed<LearnerListItem[]>(() => rows.value.map(withUnsent));
watch(newLearners, (now, before) => {
  // The school has them now, so they belong in the list.
  if (now.length < before.length) void refresh();
});
const unsent = computed(() => newLearners.value
  .filter(({ payload }) => payload.learner.institution_id === institutionId.value)
  .map(({ id, state, payload: { learner } }) => ({
    id,
    state,
    title: learnerFullName(learner),
    description: [
      learner.admission_number || t("learners.numberLater"),
      placement(learner),
    ].join(" · "),
    to: localePath(`/learners/${learner.id}`),
  })));
const filtered = computed<boolean>(() =>
  Boolean(search.value.trim())
  || levelFilter.value !== ALL
  || classFilter.value !== ALL
  || houseFilter.value !== ALL
  || sexFilter.value !== ALL
  || statusFilter.value !== "active");

useWhenSchoolKnown(institutionId, [
  loadYears,
  loadLevels,
  loadClasses,
  loadHouses,
]);

const loading = computed<boolean>(() => schoolLoading.value || (Boolean(institutionId.value) && listLoading.value));

const statusItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("learners.filters.anyStatus"),
    value: ALL,
  },
  {
    label: t("learners.filters.current"),
    value: "current",
  },
  ...learnerStatusSchema.options.map(value => ({
    label: t(`learners.statuses.${value}`),
    value,
  })),
]);
const sexItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("learners.filters.anySex"),
    value: ALL,
  },
  ...learnerSexFilterSchema.options.map(value => ({
    label: value === "unknown"
      ? t("admin.dashboard.analytics.notRecorded")
      : t(`learners.sex.${value}`),
    value,
  })),
]);
const levelItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("learners.filters.any", {
      name: terms.value.level.toLowerCase(),
    }),
    value: ALL,
  },
  ...levels.value.map(level => ({ label: level.name, value: level.id })),
  {
    label: t("admin.dashboard.analytics.noLevel"),
    value: NO_LEVEL,
  },
]);
const classItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("assessment.list.allClasses", {
      classes: terms.value.classes.toLowerCase(),
    }),
    value: ALL,
  },
  ...yearClasses.value.map(item => ({ label: item.name, value: item.id })),
]);
const houseItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("learners.filters.anyHouse"),
    value: ALL,
  },
  ...houses.value.map(house => ({ label: house.name, value: house.id })),
]);

const selectedIds = computed<string[]>(() => Object.keys(selection.value).filter(id => selection.value[id]));
/** What fits in one address. */
const MAX_CARDS = 100;
const cardsLink = computed(() => localePath({
  path: "/id-cards",
  query: {
    school: institutionId.value,
    scope: "learners",
    ids: selectedIds.value.join(","),
  },
}));
const inviteOpen = ref<boolean>(false);

const columns = computed<TableColumn<LearnerListItem>[]>(() => [
  createSelectColumn<LearnerListItem>({
    all: t("common.table.selectAll"),
    one: item => t("common.table.selectOne", {
      name: learnerFullName(item),
    }),
  }),
  {
    accessorKey: "last_name",
    header: header(t("learners.columns.name")),
    meta: {
      class: { th: "w-[32%]", td: "" },
    },
  },
  {
    accessorKey: "admission_number",
    header: header(t("learners.columns.admissionNumber")),
  },
  {
    id: "class",
    accessorFn: item => [item.current_enrolment?.level_name, item.current_enrolment?.class_name].filter(Boolean).join(" "),
    header: header(`${terms.value.level} · ${terms.value.class}`),
  },
  {
    id: "guardian",
    accessorFn: item => item.primary_guardian?.name ?? "",
    header: header(t("learners.columns.guardian")),
  },
  {
    accessorKey: "status",
    header: t("common.status"),
    meta: {
      class: { th: "w-24", td: "" },
    },
  },
]);

function clearFilters() {
  search.value = "";
  statusFilter.value = "active";
  levelFilter.value = ALL;
  classFilter.value = ALL;
  houseFilter.value = ALL;
  sexFilter.value = ALL;
}

const { run, pending: exporting } = useApiAction();
const { show } = useServerToast();
const { choiceLabel, learnerTemplate, download } = useLearnerSheet();

/** Everyone the filters find, in the columns an import reads. */
async function exportList() {
  const result = await run(() => $fetch<LearnerExportResponse>("/api/learners/export", {
    query: { institution_id: institutionId.value, ...listFilters.value, search: term.value.trim() || undefined },
  }));
  if (!result) return;

  const placed = result.data.flatMap(learner => learner.class_name ?? []);
  const housed = result.data.flatMap(learner => learner.house_name ?? []);
  const sheet = learnerTemplate({
    classes: {
      values: [
        ...new Set([
          ...yearClasses.value.map(item => item.name),
          ...placed,
        ]),
      ],
    },
    houses: {
      values: [
        ...new Set([
          ...houses.value.map(house => house.name),
          ...housed,
        ]),
      ],
    },
    rows: result.data.map(learner => ({
      ...exportCells(learner, choiceLabel),
      status: t(`learners.statuses.${learner.status}`),
    })),
    extra: [
      {
        key: "status",
        label: t("common.status"),
      },
    ],
  });
  // Health notes are not exported, so their column would always be empty.
  await download({
    ...sheet,
    columns: sheet.columns.filter(column => column.key !== "medical_notes"),
  }, t("learners.export.fileName"));

  if (result.meta.total > LEARNER_EXPORT_LIMIT) {
    show({
      kind: "warning",
      title: t("learners.export.limitTitle"),
      description: t("learners.export.limitDescription", { limit: LEARNER_EXPORT_LIMIT, total: result.meta.total }),
    });
  }
}

function placement(learner: Pick<LearnerListItem, "current_enrolment">): string {
  const enrolment = learner.current_enrolment;
  if (!enrolment) return t("learners.notPlaced");
  return enrolment.level_name && !enrolment.class_name.includes(enrolment.level_name)
    ? `${enrolment.level_name} · ${enrolment.class_name}`
    : enrolment.class_name;
}

function onSelect(_event: Event, row: { original: LearnerListItem }) {
  void navigateTo(localePath(`/learners/${row.original.id}`));
}

function onSaved(learner: Learner) {
  void navigateTo(localePath(`/learners/${learner.id}`));
}
</script>

<template>
  <div class="space-y-6">
    <LearnersSectionTabs />

    <div class="flex flex-wrap-reverse items-center justify-between gap-3">
      <div class="flex w-full flex-wrap gap-2 sm:w-auto">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          :placeholder="t('learners.search')"
          :aria-label="t('learners.search')"
          class="w-full sm:w-72"
        />

        <USelectMenu
          v-model="statusFilter"
          :items="statusItems"
          value-key="value"
          :aria-label="t('common.status')"
          class="min-w-36 flex-1 sm:w-40 sm:flex-none"
        />

        <USelectMenu
          v-if="levels.length > 0"
          v-model="levelFilter"
          :items="levelItems"
          value-key="value"
          :aria-label="terms.level"
          class="min-w-36 flex-1 sm:w-40 sm:flex-none"
        />

        <USelectMenu
          v-if="yearClasses.length > 0"
          v-model="classFilter"
          :items="classItems"
          value-key="value"
          :aria-label="terms.class"
          class="min-w-36 flex-1 sm:w-40 sm:flex-none"
        />

        <USelectMenu
          v-if="houses.length > 0"
          v-model="houseFilter"
          :items="houseItems"
          value-key="value"
          :aria-label="t('learners.form.house')"
          class="min-w-36 flex-1 sm:w-40 sm:flex-none"
        />

        <USelectMenu
          v-model="sexFilter"
          :items="sexItems"
          value-key="value"
          :aria-label="t('learners.form.sex')"
          class="min-w-36 flex-1 sm:w-36 sm:flex-none"
        />

        <UButton
          v-if="filtered"
          :label="t('learners.filters.clear')"
          color="neutral"
          variant="ghost"
          @click="clearFilters"
        />
      </div>

      <div class="ms-auto flex flex-wrap items-center gap-3">
        <UButton
          v-if="canManage && current"
          :label="t('learners.export.action')"
          icon="i-lucide-file-down"
          color="neutral"
          variant="outline"
          :loading="exporting"
          :disabled="total === 0 || !online"
          @click="exportList"
        />

        <UButton
          v-if="canManage && current"
          :label="t('learners.invite.action')"
          icon="i-lucide-mail-plus"
          color="neutral"
          variant="outline"
          :disabled="!online"
          @click="inviteOpen = true"
        />

        <UButton
          v-if="canManage && current"
          :label="t('learners.add')"
          icon="i-lucide-user-plus"
          @click="formOpen = true"
        />
      </div>
    </div>

    <p
      v-if="!online"
      class="text-sm text-muted"
    >
      {{ t(canManage ? "learners.offline.all" : "learners.offline.own") }}
    </p>

    <OfflineWaitingList
      v-if="unsent.length > 0"
      :title="t('learners.offline.unsent')"
      :items="unsent"
    />

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="5"
      />

      <AppLoadError
        v-else-if="schoolError || error"
        key="error"
        :title="t('learners.loadError')"
        :error="schoolError || error"
        @retry="refreshSchools(); refresh()"
      />

      <AppEmpty
        v-else-if="!current"
        key="no-school"
        icon="i-lucide-school"
        :title="t('academics.noSchool.title')"
        :description="t('academics.noSchool.description')"
        :actions="can('settings.manage')
          ? [{ label: t('academics.noSchool.action'), to: localePath('/settings/schools'), icon: 'i-lucide-plus' }]
          : []"
        class="surface py-16"
      />

      <AppEmpty
        v-else-if="total === 0 && !filtered"
        key="empty"
        icon="i-lucide-backpack"
        :title="t('learners.empty.title')"
        :description="t('learners.empty.description')"
        :actions="canManage
          ? [
            { label: t('learners.add'), icon: 'i-lucide-user-plus', onClick: () => { formOpen = true; } },
            { label: t('learners.import.action'), icon: 'i-lucide-file-spreadsheet', color: 'neutral', variant: 'outline', to: localePath('/learners/import') },
          ]
          : []"
        class="surface py-16"
      />

      <AppDataTable
        v-else
        key="table"
        v-model:page="page"
        v-model:sorting="sorting"
        v-model:row-selection="selection"
        :data="learners"
        :columns="columns"
        :loading="updating"
        :total="total"
        loaded
        :page-size="LIST_PAGE"
        :get-row-id="(item: LearnerListItem) => item.id"
        @select="onSelect"
      >
        <template #empty>
          <AppEmpty
            icon="i-lucide-backpack"
            :title="t('learners.empty.filteredTitle')"
            :description="t('learners.empty.filteredDescription')"
            :actions="[{ label: t('learners.filters.clear'), color: 'neutral', variant: 'outline', onClick: clearFilters }]"
          />
        </template>

        <template #last_name-cell="{ row }">
          <div class="flex min-w-0 items-center gap-3">
            <LearnersAvatar
              :learner-id="row.original.id"
              :name="learnerFullName(row.original)"
              :version="row.original.photo_version"
            />

            <div class="min-w-0">
              <ULink
                :to="localePath(`/learners/${row.original.id}`)"
                class="block font-medium text-highlighted"
                @click.stop
              >
                {{ learnerDisplayName(row.original) }}
              </ULink>

              <p
                v-if="row.original.preferred_name"
                class="truncate text-xs text-muted"
              >
                {{ learnerFullName(row.original) }}
              </p>
            </div>
          </div>
        </template>

        <template #admission_number-cell="{ row }">
          <span class="text-xs text-default">{{ row.original.admission_number }}</span>
        </template>

        <template #class-cell="{ row }">
          <span :class="row.original.current_enrolment ? 'text-default' : 'text-muted'">
            {{ placement(row.original) }}
          </span>
        </template>

        <template #guardian-cell="{ row }">
          <div
            v-if="row.original.primary_guardian"
            class="min-w-0"
          >
            <p class="text-default">
              {{ row.original.primary_guardian.name }}
            </p>

            <p class="text-xs whitespace-nowrap text-muted tabular-nums">
              {{ formatPhone(row.original.primary_guardian.phone) }}
            </p>
          </div>

          <span
            v-else
            class="text-muted"
          >—</span>
        </template>

        <template #status-cell="{ row }">
          <UBadge
            :label="t(`learners.statuses.${row.original.status}`)"
            :color="learnerStatusColor[row.original.status]"
            variant="subtle"
            size="sm"
          />
        </template>
      </AppDataTable>
    </div>

    <AppSelectionBar
      :count="selectedIds.length"
      @clear="selection = {}"
    >
      <UButton
        :to="selectedIds.length > MAX_CARDS ? undefined : cardsLink"
        target="_blank"
        :label="t('learners.idCard.print')"
        icon="i-lucide-id-card"
        color="neutral"
        variant="outline"
        size="sm"
        :disabled="selectedIds.length > MAX_CARDS || !online"
      />

      <UButton
        v-if="canManage"
        :label="t('learners.invite.action')"
        icon="i-lucide-mail-plus"
        size="sm"
        :disabled="selectedIds.length > MAX_CARDS || !online"
        @click="inviteOpen = true"
      />
    </AppSelectionBar>

    <LearnersInviteForm
      v-if="canManage && current"
      v-model:open="inviteOpen"
      :institution="current"
      :learner-ids="selectedIds"
      @saved="selection = {}"
    />

    <LearnersLearnerForm
      v-if="canManage && current"
      v-model:open="formOpen"
      :institution="current"
      :years="years"
      :levels="levels"
      :classes="allClasses"
      :houses="houses"
      @saved="onSaved"
    />
  </div>
</template>
