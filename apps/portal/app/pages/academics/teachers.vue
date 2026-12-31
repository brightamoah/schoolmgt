<script lang="ts" setup>
import type { AcademicYear, AcademicYearListResponse, ClassGroup, Course, StaffOption } from "@athena/contracts";
import type { DropdownMenuItem, SelectMenuItem, TableColumn } from "@nuxt/ui";
import { UButton } from "#components";

definePageMeta({
  middleware: ["auth", "permission"],
  permission: "academics.manage",
});

interface TeacherRow {
  person: StaffOption;
  name: string;
  /** Classes they are class teacher of. */
  classNames: string[];
  courseNames: string[];
  taughtSubjects: number;
  taughtClasses: number;
}

const { t } = useI18n();
const { current } = useCurrentInstitution();
const confirm = useConfirm();
const { run } = useApiAction();
const institutionId = computed<string | undefined>(() => current.value?.id);
const { staff, colleagues, teachers, subjects, loading, error, refresh } = useTeachers(() => institutionId.value);

const query = { institution_id: institutionId };
const { data: yearData } = useCachedFetch<AcademicYearListResponse>("/api/academics/years", {
  key: () => `academic-years-${institutionId.value}`,
  query,
});
const { data: classData, refresh: refreshClasses } = useCachedFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
  key: () => `academic-classes-${institutionId.value}-all`,
  query,
});
const { data: courseData } = useCachedFetch<{ data: Course[] }>("/api/academics/courses", {
  key: () => `academic-courses-${institutionId.value}`,
  query,
});

const years = computed<AcademicYear[]>(() => yearData.value?.data ?? []);
const chosenYear = ref<string | undefined>(undefined);
const yearId = computed<string | undefined>({
  get: () => chosenYear.value ?? (years.value.find(year => year.status === "active") ?? years.value[0])?.id,
  set: (value) => {
    chosenYear.value = value;
  },
});
const year = computed<AcademicYear | undefined>(() => years.value.find(item => item.id === yearId.value));
const yearItems = computed<SelectMenuItem[]>(() => years.value.map(item => ({ label: item.name, value: item.id })));

const classes = computed<ClassGroup[]>(() =>
  (classData.value?.data ?? []).filter(item => item.academic_year_id === yearId.value));
const courses = computed<Course[]>(() => courseData.value?.data ?? []);
const courseNames = computed<Map<string, string>>(() => new Map(courses.value.map(item => [item.id, item.name])));
const names = computed<Map<string, string>>(() => new Map(staff.value.map(item => [item.user_id, item.name])));

const rows = computed<TeacherRow[]>(() => teachers.value.map((person) => {
  const taught = classes.value.flatMap(item => item.subject_teachers
    .filter(teacher => teacher.user_id === person.user_id)
    .map(teacher => ({ classId: item.id, courseId: teacher.course_id })));
  return {
    person,
    name: person.name,
    classNames: classes.value
      .filter(item => item.teachers.some(teacher => teacher.user_id === person.user_id))
      .map(item => item.name),
    courseNames: [
      ...subjects.value.get(person.user_id) ?? [],
    ]
      .flatMap(id => courseNames.value.get(id) ?? [])
      .sort((a, b) => a.localeCompare(b)),
    taughtSubjects: new Set(taught.map(item => item.courseId)).size,
    taughtClasses: new Set(taught.map(item => item.classId)).size,
  };
}));

const search = ref<string>("");
const shown = computed<TeacherRow[]>(() => {
  const term = search.value.trim().toLowerCase();
  return term
    ? rows.value.filter(row => [
        row.name,
        ...row.courseNames,
        ...row.classNames,
      ]
        .some(value => value.toLowerCase().includes(term)))
    : rows.value;
});

const columns = computed<TableColumn<TeacherRow>[]>(() => [
  {
    accessorKey: "name",
    header: createSortableHeader(t("common.name"), UButton, { size: "sm" }),
  },
  {
    id: "classes",
    header: t("academics.teachers.columns.classes"),
  },
  {
    id: "subjects",
    header: t("academics.teachers.columns.subjects"),
  },
  {
    accessorKey: "taughtClasses",
    header: createSortableHeader(t("academics.teachers.columns.taught"), UButton, { size: "sm" }),
  },
  createActionsColumn(t("common.more"), row => actions(row)),
]);

const addOpen = ref<boolean>(false);
const editOpen = ref<boolean>(false);
const editing = ref<StaffOption | null>(null);
function edit(row: TeacherRow) {
  editing.value = row.person;
  editOpen.value = true;
}

function reload() {
  void refresh();
  void refreshClasses();
}

async function remove(row: TeacherRow) {
  const confirmed = await confirm({
    type: "delete",
    title: t("academics.teachers.removeConfirm.title", { name: row.name }),
    description: t("academics.teachers.removeConfirm.description"),
    confirmLabel: t("academics.teachers.remove"),
  });
  if (!confirmed) return;
  const result = await run(() => $fetch(`/api/academics/teachers/${row.person.user_id}`, {
    method: "DELETE",
    query: { institution_id: institutionId.value },
  }));
  if (result) void refresh();
}

function actions(row: TeacherRow): DropdownMenuItem[][] {
  return [
    [
      {
        label: t("common.edit"),
        icon: "i-lucide-pencil",
        onSelect: () => edit(row),
      },
    ],
    [
      {
        label: t("academics.teachers.remove"),
        icon: "i-lucide-user-round-x",
        color: "error",
        onSelect: () => remove(row),
      },
    ],
  ];
}

const FEW = 3;
</script>

<template>
  <div class="space-y-4">
    <UPageCard
      :title="t('academics.teachers.title')"
      :description="t('academics.teachers.description')"
      variant="naked"
      orientation="horizontal"
    >
      <div
        v-if="rows.length > 0"
        class="flex flex-wrap gap-2 lg:ms-auto lg:flex-nowrap"
      >
        <UInput
          v-model="search"
          icon="i-lucide-search"
          :placeholder="t('academics.teachers.search')"
          :aria-label="t('common.search')"
          class="w-full sm:w-60"
        />

        <USelectMenu
          v-if="yearItems.length > 0"
          v-model="yearId"
          :items="yearItems"
          value-key="value"
          :aria-label="t('academics.classes.year')"
          icon="i-lucide-calendar-range"
          class="w-full sm:w-44"
        />

        <UButton
          :label="t('academics.teachers.add')"
          icon="i-lucide-plus"
          class="shrink-0"
          @click="addOpen = true"
        />
      </div>
    </UPageCard>

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="4"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('academics.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="rows.length === 0"
        key="empty"
        icon="i-lucide-presentation"
        :title="t('academics.teachers.empty.title')"
        :description="t('academics.teachers.empty.description')"
        :actions="[{ label: t('academics.teachers.add'), icon: 'i-lucide-plus', onClick: () => { addOpen = true; } }]"
        class="surface py-14"
      />

      <AppDataTable
        v-else
        key="table"
        :data="shown"
        :columns="columns"
        :get-row-id="row => row.person.user_id"
        :empty="t('academics.teachers.noMatch')"
        @select="(_event, row) => edit(row.original)"
      >
        <template #name-cell="{ row }">
          <UUser
            :name="row.original.name"
            :description="t(`roles.${row.original.person.role}`)"
            :avatar="personAvatar(row.original.person.user_id, row.original.name)"
            size="sm"
          />
        </template>

        <template #classes-cell="{ row }">
          <span :class="row.original.classNames.length > 0 ? 'font-medium text-highlighted' : 'text-dimmed'">
            {{ row.original.classNames.join(", ") || "—" }}
          </span>
        </template>

        <template #subjects-cell="{ row }">
          <div
            v-if="row.original.courseNames.length > 0"
            class="flex flex-wrap items-center gap-1"
          >
            <UBadge
              v-for="course in row.original.courseNames.slice(0, FEW)"
              :key="course"
              :label="course"
              color="neutral"
              variant="subtle"
              size="sm"
            />

            <span
              v-if="row.original.courseNames.length > FEW"
              class="text-xs text-muted"
            >{{ t("academics.teachers.more", { count: row.original.courseNames.length - FEW }) }}</span>
          </div>

          <span
            v-else
            class="text-dimmed"
          >—</span>
        </template>

        <template #taughtClasses-cell="{ row }">
          <span v-if="row.original.taughtSubjects > 0">
            {{ t("academics.teachers.taught", {
              subjects: t("academics.teachers.subjectCount", { count: row.original.taughtSubjects }, row.original.taughtSubjects),
              classes: t("academics.teachers.classCount", { count: row.original.taughtClasses }, row.original.taughtClasses),
            }) }}
          </span>

          <span
            v-else
            class="text-dimmed"
          >—</span>
        </template>
      </AppDataTable>
    </div>

    <template v-if="institutionId">
      <AcademicsTeacherAddForm
        v-model:open="addOpen"
        :institution-id="institutionId"
        :staff="colleagues"
        :known="new Set(subjects.keys())"
        @saved="refresh()"
      />

      <AcademicsTeacherForm
        v-if="editing"
        :key="`${editing.user_id}-${yearId}`"
        v-model:open="editOpen"
        :person="editing"
        :institution-id="institutionId"
        :year="year"
        :classes="classes"
        :courses="courses"
        :course-ids="[...subjects.get(editing.user_id) ?? []]"
        :names="names"
        @saved="reload"
      />
    </template>
  </div>
</template>
