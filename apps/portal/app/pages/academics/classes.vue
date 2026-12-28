<script lang="ts" setup>
import type {
  AcademicYear,
  AcademicYearListResponse,
  ClassGroup,
  EducationLevel,
  Programme,
  StaffOption,
} from "@athena/contracts";
import type { DropdownMenuItem, SelectMenuItem, TableColumn } from "@nuxt/ui";
import { UButton } from "#components";

const { t } = useI18n();
const optimistic = useOptimistic();
const localePath = useLocalePath();
const terms = useAcademicTerms();
const { current } = useCurrentInstitution();
const { can } = usePermissions();
const confirm = useConfirm();

const canManage = computed<boolean>(() => can("academics.manage"));
const canViewLearners = computed<boolean>(() => can("learners.view"));
const institutionId = computed(() => current.value?.id);

const formOpen = ref<boolean>(false);
const teachersOpen = ref<boolean>(false);
const rosterOpen = ref<boolean>(false);
const editing = ref<ClassGroup | null>(null);
const selectedYearId = ref<string | undefined>(undefined);

const { data: yearData, status: yearStatus } = useFetch<AcademicYearListResponse>("/api/academics/years", {
  method: "GET",
  key: () => `academic-years-${institutionId.value}`,
  query: { institution_id: institutionId },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const { data: levelData } = useFetch<{ data: EducationLevel[] }>("/api/academics/levels", {
  method: "GET",
  key: () => `academic-levels-${institutionId.value}`,
  query: { institution_id: institutionId },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const { data: programmeData } = useFetch<{ data: Programme[] }>("/api/academics/programmes", {
  method: "GET",
  key: () => `academic-programmes-${institutionId.value}`,
  query: { institution_id: institutionId },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const { data: staffData } = useFetch<{ data: StaffOption[] }>("/api/academics/staff", {
  method: "GET",
  key: "academic-staff",
  lazy: true,
  getCachedData: getCachedFetchData,
  immediate: canManage.value,
});

const years = computed<AcademicYear[]>(() => yearData.value?.data ?? []);
const levels = computed<EducationLevel[]>(() => levelData.value?.data ?? []);
const programmes = computed<Programme[]>(() => programmeData.value?.data ?? []);
const staff = computed<StaffOption[]>(() => staffData.value?.data ?? []);

// Default to the current year, else the most recent one.
watch(years, (list) => {
  if (selectedYearId.value && list.some(year => year.id === selectedYearId.value)) return;
  selectedYearId.value = (list.find(year => year.status === "active") ?? list[0])?.id;
}, { immediate: true });

const { data, status, error, refresh } = useFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
  method: "GET",
  key: () => `academic-classes-${institutionId.value}-${selectedYearId.value}`,
  query: { institution_id: institutionId, academic_year_id: selectedYearId },
  lazy: true,
  getCachedData: getCachedFetchData,
  // Fetched explicitly below once a year is chosen; avoids a request without a year.
  immediate: false,
  watch: false,
});

watch(selectedYearId, (value) => {
  if (value) void refresh();
}, { immediate: true });

const classes = computed<ClassGroup[]>(() => data.value?.data ?? []);
/** The year is chosen in the browser, so the server waits too instead of saying there are no classes. */
const loading = computed<boolean>(() =>
  (yearStatus.value === "pending" && !yearData.value)
  || (years.value.length > 0 && status.value !== "success" && status.value !== "error" && !data.value),
);

const selectedYear = computed<AcademicYear | undefined>(() =>
  years.value.find(year => year.id === selectedYearId.value),
);
const yearClosed = computed<boolean>(() => selectedYear.value?.status === "closed");

const yearItems = computed<SelectMenuItem[]>(() =>
  years.value.map(year => ({
    label: year.status === "active"
      ? `${year.name} · ${t("academics.periodStatus.active")}`
      : year.name,
    value: year.id,
  })),
);

const levelNames = computed<Map<string, string>>(() => new Map(levels.value.map(level => [level.id, level.name])));
const programmeNames = computed<Map<string, string>>(() => new Map(programmes.value.map(item => [item.id, item.name])));
const staffNames = computed<Map<string, string>>(() => new Map(staff.value.map(person => [person.user_id, person.name])));

function teacherSummary(classGroup: ClassGroup): string {
  if (classGroup.teachers.length === 0) {
    const count = new Set(classGroup.subject_teachers.map(teacher => teacher.user_id)).size;
    return count > 0
      ? t("academics.classes.subjectTeachers", { count }, count)
      : t("academics.classes.noTeacher");
  }
  const lead = classGroup.teachers.find(teacher => teacher.role === "lead") ?? classGroup.teachers[0]!;
  const name = staffNames.value.get(lead.user_id);
  const others = classGroup.teachers.length - 1;
  if (!name) return String(classGroup.teachers.length);
  return others > 0
    ? `${name} +${others}`
    : name;
}

const columns = computed<TableColumn<ClassGroup>[]>(() => [
  {
    accessorKey: "name",
    header: createSortableHeader(terms.value.class, UButton, { size: "sm" }),
  },
  {
    id: "level_id",
    accessorFn: row => levels.value.findIndex(level => level.id === row.level_id),
    header: createSortableHeader(terms.value.level, UButton, { size: "sm" }),
  },
  ...(programmes.value.length > 0
    ? [
        {
          id: "programme_id",
          accessorFn: (row: ClassGroup) => programmes.value.find(item => item.id === row.programme_id)?.name ?? "",
          header: createSortableHeader<ClassGroup>(t("academics.classes.columns.programme"), UButton, { size: "sm" }),
        },
      ]
    : []),
  {
    id: "teachers",
    header: t("academics.classes.columns.teachers"),
  },
  {
    accessorKey: "capacity",
    header: createSortableHeader(t("academics.classes.columns.capacity"), UButton, { size: "sm" }),
  },
  createActionsColumn(t("common.more"), row => actions(row)),
]);

function openForm(classGroup: ClassGroup | null) {
  editing.value = classGroup;
  formOpen.value = true;
}

function openRoster(classGroup: ClassGroup) {
  editing.value = classGroup;
  rosterOpen.value = true;
}

function openTeachers(classGroup: ClassGroup) {
  editing.value = classGroup;
  teachersOpen.value = true;
}

async function remove(classGroup: ClassGroup) {
  const confirmed = await confirm({
    type: "delete",
    title: t("academics.classes.deleteConfirm.title", { name: classGroup.name }),
    description: t("academics.classes.deleteConfirm.description"),
    confirmLabel: t("common.delete"),
  });
  if (!confirmed) return;

  await optimistic(
    data,
    shown => ({
      ...shown,
      data: shown.data.filter(item => item.id !== classGroup.id),
    }),
    () => $fetch(`/api/academics/classes/${classGroup.id}`, { method: "DELETE" }),
    refresh,
  );
}

/** A row opens what its menu lists first: the learners, or the class itself. */
const onSelect = computed(() => {
  if (canViewLearners.value) return (_event: Event, row: { original: ClassGroup }) => openRoster(row.original);
  return canManage.value && !yearClosed.value
    ? (_event: Event, row: { original: ClassGroup }) => openForm(row.original)
    : undefined;
});

function actions(classGroup: ClassGroup): DropdownMenuItem[][] {
  const learners: DropdownMenuItem[] = canViewLearners.value
    ? [
        {
          label: t("learners.roster.open"),
          icon: "i-lucide-backpack",
          onSelect: () => openRoster(classGroup),
        },
      ]
    : [];
  const manage: DropdownMenuItem[][] = canManage.value && !yearClosed.value
    ? [
        [
          {
            label: t("common.edit"),
            icon: "i-lucide-pencil",
            onSelect: () => openForm(classGroup),
          },
          {
            label: t("academics.classes.teachers.manage"),
            icon: "i-lucide-user-round-cog",
            onSelect: () => openTeachers(classGroup),
          },
        ],
        [
          {
            label: t("common.delete"),
            icon: "i-lucide-trash-2",
            color: "error",
            onSelect: () => remove(classGroup),
          },
        ],
      ]
    : [];
  return [learners, ...manage].filter(group => group.length > 0);
}

function onSaved(academicYearId: string) {
  if (academicYearId !== selectedYearId.value) selectedYearId.value = academicYearId;
  else void refresh();
}
</script>

<template>
  <div class="space-y-4">
    <UPageCard
      :title="terms.classes"
      :description="t('academics.classes.description')"
      variant="naked"
      orientation="horizontal"
    >
      <div
        v-if="years.length > 0"
        class="flex flex-wrap gap-2 lg:ms-auto"
      >
        <USelectMenu
          v-model="selectedYearId"
          :items="yearItems"
          value-key="value"
          :aria-label="t('academics.classes.year')"
          icon="i-lucide-calendar-range"
          class="w-full sm:w-56"
        />

        <SetupImportButton list="classes" />

        <UButton
          v-if="canManage && !yearClosed && classes.length > 0"
          :label="t('academics.classes.add')"
          icon="i-lucide-plus"
          @click="openForm(null)"
        />
      </div>
    </UPageCard>

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="4"
      />

      <AppEmpty
        v-else-if="years.length === 0"
        key="need-year"
        icon="i-lucide-calendar-range"
        :title="t('academics.classes.needYear.title')"
        :description="t('academics.classes.needYear.description')"
        :actions="[{ label: t('academics.classes.needYear.action'), to: localePath('/academics'), icon: 'i-lucide-calendar-range' }]"
        class="surface py-14"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('academics.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="classes.length === 0"
        key="empty"
        icon="i-lucide-users-round"
        :title="t('academics.classes.empty.title')"
        :description="t('academics.classes.empty.description')"
        :actions="canManage && !yearClosed ? [{ label: t('academics.classes.add'), icon: 'i-lucide-plus', onClick: () => openForm(null) }] : []"
        class="surface py-14"
      />

      <AppDataTable
        v-else
        key="table"
        :data="classes"
        :columns="columns"
        :on-select="onSelect"
      >
        <template #name-cell="{ row }">
          <div class="min-w-0">
            <p class="flex items-center gap-2 font-medium text-highlighted">
              {{ row.original.name }}
              <UBadge
                v-if="row.original.status === 'archived'"
                :label="t('academics.classes.statuses.archived')"
                color="neutral"
                variant="subtle"
                size="sm"
              />
            </p>

            <p class="text-xs text-muted">
              {{ row.original.code }}<template v-if="row.original.room">
                <span class="mx-1 text-dimmed">·</span>{{ row.original.room }}
              </template>
            </p>
          </div>
        </template>

        <template #level_id-cell="{ row }">
          {{ row.original.level_id ? levelNames.get(row.original.level_id) ?? "—" : "—" }}
        </template>

        <template #programme_id-cell="{ row }">
          {{ row.original.programme_id ? programmeNames.get(row.original.programme_id) ?? "—" : "—" }}
        </template>

        <template #teachers-cell="{ row }">
          <span :class="row.original.teachers.length === 0 ? 'text-muted' : 'text-default'">
            {{ teacherSummary(row.original) }}
          </span>
        </template>

        <template #capacity-cell="{ row }">
          <span class="tabular-nums">{{ row.original.capacity ?? "—" }}</span>
        </template>
      </AppDataTable>
    </div>

    <LearnersClassRoster
      v-if="canViewLearners && current && editing"
      v-model:open="rosterOpen"
      :institution-id="current.id"
      :class-group="editing"
    />

    <template v-if="canManage && current">
      <AcademicsClassForm
        v-model:open="formOpen"
        :institution="current"
        :years="years"
        :levels="levels"
        :programmes="programmes"
        :class-group="editing"
        :classes="classes"
        :default-year-id="selectedYearId"
        @saved="onSaved"
      />

      <AcademicsClassTeachersForm
        v-if="editing && institutionId"
        v-model:open="teachersOpen"
        :class-group="editing"
        :classes="classes"
        :staff="staff"
        :institution-id="institutionId"
        @saved="refresh()"
      />
    </template>
  </div>
</template>
