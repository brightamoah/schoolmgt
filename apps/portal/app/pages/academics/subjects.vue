<script lang="ts" setup>
import type { CatalogStatus, Course } from "@athena/contracts";
import type { BadgeProps, DropdownMenuItem, TableColumn } from "@nuxt/ui";
import { UButton } from "#components";

const { t } = useI18n();
const optimistic = useOptimistic();
const terms = useAcademicTerms();
const { current } = useCurrentInstitution();
const { can } = usePermissions();
const confirm = useConfirm();

const canManage = computed<boolean>(() => can("academics.manage"));
const formOpen = ref<boolean>(false);
const editing = ref<Course | null>(null);
const search = ref<string>("");

const STATUS_COLOR: Record<CatalogStatus, BadgeProps["color"]> = {
  draft: "warning",
  active: "success",
  archived: "neutral",
};

const { data, status, error, refresh } = useFetch<{ data: Course[] }>("/api/academics/courses", {
  method: "GET",
  key: () => `academic-courses-${current.value?.id}`,
  query: {
    institution_id: computed(() => current.value?.id),
  },
  lazy: true,
  getCachedData: getCachedFetchData,
});

const courses = computed<Course[]>(() => data.value?.data ?? []);
const loading = computed<boolean>(() => status.value === "pending" && !data.value);

const filtered = computed<Course[]>(() => {
  const term = search.value.trim().toLowerCase();
  if (!term) return courses.value;
  return courses.value.filter(course =>
    [course.name, course.code, course.department ?? ""].some(value => value.toLowerCase().includes(term)),
  );
});

const columns = computed<TableColumn<Course>[]>(() => [
  {
    accessorKey: "name",
    header: createSortableHeader(t("common.name"), UButton, { size: "sm" }),
  },
  {
    accessorKey: "department",
    header: createSortableHeader(t("academics.subjects.columns.department"), UButton, { size: "sm" }),
  },
  {
    accessorKey: "credits",
    header: createSortableHeader(t("academics.subjects.columns.credits"), UButton, { size: "sm" }),
  },
  {
    accessorKey: "status",
    header: createSortableHeader(t("common.status"), UButton, { size: "sm" }),
  },
  createActionsColumn(t("common.more"), row => canManage.value
    ? actions(row)
    : []),
]);

function openForm(course: Course | null) {
  editing.value = course;
  formOpen.value = true;
}

/** People who can only look keep a plain table. */
const onSelect = computed(() => canManage.value
  ? (_event: Event, row: { original: Course }) => openForm(row.original)
  : undefined);

async function remove(course: Course) {
  const confirmed = await confirm({
    type: "delete",
    title: t("academics.subjects.deleteConfirm.title", { name: course.name }),
    description: t("academics.subjects.deleteConfirm.description"),
    confirmLabel: t("common.delete"),
  });
  if (!confirmed) return;

  await optimistic(
    data,
    shown => ({
      ...shown,
      data: shown.data.filter(item => item.id !== course.id),
    }),
    () => $fetch(`/api/academics/courses/${course.id}`, { method: "DELETE" }),
    refresh,
  );
}

function actions(course: Course): DropdownMenuItem[][] {
  return [
    [
      {
        label: t("common.edit"),
        icon: "i-lucide-pencil",
        onSelect: () => openForm(course),
      },
    ],
    [
      {
        label: t("common.delete"),
        icon: "i-lucide-trash-2",
        color: "error",
        onSelect: () => remove(course),
      },
    ],
  ];
}
</script>

<template>
  <div class="space-y-4">
    <UPageCard
      :title="terms.courses"
      :description="t('academics.subjects.description')"
      variant="naked"
      orientation="horizontal"
    >
      <div class="flex flex-wrap gap-2 lg:ms-auto">
        <UInput
          v-if="courses.length > 0"
          v-model="search"
          icon="i-lucide-search"
          :placeholder="t('common.search')"
          :aria-label="t('common.search')"
          class="w-full sm:w-56"
        />

        <SetupImportButton list="subjects" />

        <UButton
          v-if="canManage && courses.length > 0"
          :label="t('academics.subjects.add')"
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

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('academics.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="courses.length === 0"
        key="empty"
        icon="i-lucide-book-open"
        :title="t('academics.subjects.empty.title')"
        :description="t('academics.subjects.empty.description')"
        :actions="canManage ? [{ label: t('academics.subjects.add'), icon: 'i-lucide-plus', onClick: () => openForm(null) }] : []"
        class="surface py-14"
      />

      <AppDataTable
        v-else
        key="table"
        :data="filtered"
        :columns="columns"
        :on-select="onSelect"
        :empty="t('people.members.empty.title')"
      >
        <template #name-cell="{ row }">
          <div class="min-w-0">
            <p class="font-medium text-highlighted">
              {{ row.original.name }}
            </p>

            <p class="text-xs text-muted">
              {{ row.original.code }}
            </p>
          </div>
        </template>

        <template #department-cell="{ row }">
          {{ row.original.department ?? "—" }}
        </template>

        <template #credits-cell="{ row }">
          <span class="tabular-nums">{{ row.original.credits ?? "—" }}</span>
        </template>

        <template #status-cell="{ row }">
          <UBadge
            :label="t(`academics.catalogStatus.${row.original.status}`)"
            :color="STATUS_COLOR[row.original.status]"
            variant="subtle"
            size="sm"
          />
        </template>
      </AppDataTable>
    </div>

    <AcademicsCourseForm
      v-if="canManage && current"
      v-model:open="formOpen"
      :institution-id="current.id"
      :course="editing"
      :codes="courses.map(item => item.code)"
      :departments="courses.map(item => item.department)"
      @saved="refresh()"
    />
  </div>
</template>
