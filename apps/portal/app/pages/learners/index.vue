<script lang="ts" setup>
import type {
  AcademicYear,
  AcademicYearListResponse,
  ClassGroup,
  EducationLevel,
  House,
  HouseListResponse,
  Learner,
  LearnerListItem,
  LearnerListResponse,
  LearnerStatus,
} from "@athena/contracts";
import type { SelectMenuItem, TableColumn } from "@nuxt/ui";
import { learnerStatusSchema } from "@athena/contracts";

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

/** Filters use "all" because Reka UI selects cannot hold an empty value. */
const ALL = "all";
const PAGE_SIZE = 25;

const canManage = computed<boolean>(() => can("learners.manage"));
const institutionId = computed(() => current.value?.id);

const search = ref<string>("");
const debouncedSearch = ref<string>("");
const statusFilter = ref<LearnerStatus | typeof ALL>("active");
const levelFilter = ref<string>(ALL);
const classFilter = ref<string>(ALL);
const houseFilter = ref<string>(ALL);
const page = ref<number>(1);
const formOpen = ref<boolean>(false);
let searchTimer: ReturnType<typeof setTimeout> | undefined;

// Wait for a pause in typing before asking the server.
watch(search, (value) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    debouncedSearch.value = value;
  }, 300);
});
onBeforeUnmount(() => clearTimeout(searchTimer));

watch([
  debouncedSearch,
  statusFilter,
  levelFilter,
  classFilter,
  houseFilter,
  institutionId,
], () => {
  page.value = 1;
});
watch(institutionId, () => {
  levelFilter.value = ALL;
  classFilter.value = ALL;
  houseFilter.value = ALL;
});
watch(levelFilter, () => {
  classFilter.value = ALL;
});

const { data: yearData } = useFetch<AcademicYearListResponse>("/api/academics/years", {
  method: "GET",
  key: () => `academic-years-${institutionId.value}`,
  query: { institution_id: institutionId },
  lazy: true,
  getCachedData: getCachedFetchData,
  immediate: Boolean(institutionId.value),
});
const { data: levelData } = useFetch<{ data: EducationLevel[] }>("/api/academics/levels", {
  method: "GET",
  key: () => `academic-levels-${institutionId.value}`,
  query: { institution_id: institutionId },
  lazy: true,
  getCachedData: getCachedFetchData,
  immediate: Boolean(institutionId.value),
});
const { data: classData } = useFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
  method: "GET",
  key: () => `academic-classes-${institutionId.value}-all`,
  query: { institution_id: institutionId },
  lazy: true,
  getCachedData: getCachedFetchData,
  immediate: Boolean(institutionId.value),
});
const { data: houseData } = useFetch<HouseListResponse>("/api/learners/houses", {
  method: "GET",
  key: () => `learner-houses-${institutionId.value}`,
  query: { institution_id: institutionId },
  lazy: true,
  getCachedData: getCachedFetchData,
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

const filtered = computed<boolean>(() =>
  Boolean(debouncedSearch.value.trim())
  || levelFilter.value !== ALL
  || classFilter.value !== ALL
  || houseFilter.value !== ALL
  || statusFilter.value !== "active");

const { data, status, error, refresh } = useFetch<LearnerListResponse>("/api/learners", {
  method: "GET",
  key: () => `learners-${institutionId.value}-${statusFilter.value}-${levelFilter.value}-${classFilter.value}-${houseFilter.value}-${debouncedSearch.value.trim()}-${page.value}`,
  query: {
    institution_id: institutionId,
    search: computed(() => debouncedSearch.value.trim() || undefined),
    status: computed(() => filterValue(statusFilter.value)),
    level_id: computed(() => filterValue(levelFilter.value)),
    class_group_id: computed(() => filterValue(classFilter.value)),
    house_id: computed(() => filterValue(houseFilter.value)),
    academic_year_id: computed(() =>
      levelFilter.value !== ALL || classFilter.value !== ALL
        ? currentYear.value?.id
        : undefined),
    page,
    page_size: PAGE_SIZE,
  },
  lazy: true,
  getCachedData: getCachedFetchData,
  immediate: Boolean(institutionId.value),
});

const learners = computed<LearnerListItem[]>(() => data.value?.data ?? []);
const total = computed<number>(() => data.value?.meta.total ?? 0);
const loading = computed<boolean>(() => schoolLoading.value || (status.value === "pending" && !data.value));

const statusItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("learners.filters.anyStatus"),
    value: ALL,
  },
  ...learnerStatusSchema.options.map(value => ({
    label: t(`learners.statuses.${value}`),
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
]);
const classItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("learners.filters.any", {
      name: terms.value.class.toLowerCase(),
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

const columns = computed<TableColumn<LearnerListItem>[]>(() => [
  {
    accessorKey: "last_name",
    header: t("learners.columns.name"),
  },
  {
    accessorKey: "admission_number",
    header: t("learners.columns.admissionNumber"),
  },
  { id: "class", header: `${terms.value.level} · ${terms.value.class}` },
  {
    id: "guardian",
    header: t("learners.columns.guardian"),
  },
  {
    accessorKey: "status",
    header: t("common.status"),
  },
]);

function clearFilters() {
  search.value = "";
  debouncedSearch.value = "";
  statusFilter.value = "active";
  levelFilter.value = ALL;
  classFilter.value = ALL;
  houseFilter.value = ALL;
}

function placement(learner: LearnerListItem): string {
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
          class="w-40"
        />

        <USelectMenu
          v-if="levels.length > 0"
          v-model="levelFilter"
          :items="levelItems"
          value-key="value"
          :aria-label="terms.level"
          class="w-40"
        />

        <USelectMenu
          v-if="yearClasses.length > 0"
          v-model="classFilter"
          :items="classItems"
          value-key="value"
          :aria-label="terms.class"
          class="w-40"
        />

        <USelectMenu
          v-if="houses.length > 0"
          v-model="houseFilter"
          :items="houseItems"
          value-key="value"
          :aria-label="t('learners.form.house')"
          class="w-40"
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
        <AcademicsSchoolSwitcher />

        <UButton
          v-if="canManage && current"
          :label="t('learners.add')"
          icon="i-lucide-user-plus"
          @click="formOpen = true"
        />
      </div>
    </div>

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

      <UEmpty
        v-else-if="!current"
        key="no-school"
        variant="naked"
        :title="t('academics.noSchool.title')"
        :description="t('academics.noSchool.description')"
        :actions="can('settings.manage')
          ? [{ label: t('academics.noSchool.action'), to: localePath('/settings/schools'), icon: 'i-lucide-plus' }]
          : []"
        class="surface py-16"
      />

      <UEmpty
        v-else-if="total === 0 && !filtered"
        key="empty"
        variant="naked"
        :title="t('learners.empty.title')"
        :description="t('learners.empty.description')"
        :actions="canManage ? [{ label: t('learners.add'), icon: 'i-lucide-user-plus', onClick: () => { formOpen = true; } }] : []"
        class="surface py-16"
      />

      <AppDataTable
        v-else
        key="table"
        v-model:page="page"
        :data="learners"
        :columns="columns"
        :loading="status === 'pending'"
        :total="total"
        :page-size="PAGE_SIZE"
        @select="onSelect"
      >
        <template #empty>
          <UEmpty
            variant="naked"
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
                class="block truncate font-medium text-highlighted"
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
            <p class="truncate text-default">
              {{ row.original.primary_guardian.name }}
            </p>

            <p class="truncate text-xs text-muted tabular-nums">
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
