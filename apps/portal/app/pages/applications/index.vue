<script lang="ts" setup>
import type {
  ApplicationListResponse,
  ApplicationStatus,
  ApplicationSummary,
  Institution,
  Intake,
  SubmitApplicationInput,
} from "@athena/contracts";
import type { SelectMenuItem, TableColumn } from "@nuxt/ui";
import { applicationStatusSchema } from "@athena/contracts";

const { institution } = defineProps<{ institution: Institution }>();

const { t, locale } = useI18n();
const localePath = useLocalePath();
const terms = useAcademicTerms();
const { can } = usePermissions();
const { run, pending } = useApiAction();

const ALL = "all";
const PIPELINE_STAGES: readonly ApplicationStatus[] = [
  "submitted",
  "under_review",
  "waitlisted",
  "offered",
  "accepted",
  "enrolled",
];
const intakeFilter = ref<string>(ALL);
const statusFilter = ref<ApplicationStatus | typeof ALL>(ALL);
const formOpen = ref<boolean>(false);

const { data: intakeData } = useCachedFetch<{ data: Intake[] }>("/api/applications/intakes", {
  key: () => `intakes-${institution.id}`,
  query: { institution_id: institution.id },
});
const intakes = computed<Intake[]>(() => intakeData.value?.data ?? []);

const {
  data,
  rows,
  total,
  error,
  refresh,
  loading,
  updating,
  search,
  page,
  sorting,
  header,
} = usePagedList<ApplicationListResponse>("/api/applications", {
  name: "applications",
  filters: () => ({
    institution_id: institution.id,
    intake_id: intakeFilter.value === ALL
      ? undefined
      : intakeFilter.value,
    status: statusFilter.value === ALL
      ? undefined
      : statusFilter.value,
  }),
  searchIn: item => [
    item.first_name,
    item.last_name,
    item.reference,
    item.guardian_phone,
  ],
  id: item => item.id,
});

const intakeItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("applications.list.allIntakes"),
    value: ALL,
  },
  ...intakes.value.map(item => ({ label: item.name, value: item.id })),
]);
const pipeline = computed(() => {
  const counts = data.value?.counts ?? {};
  return PIPELINE_STAGES.map(stage => ({
    stage,
    label: t(`applications.statuses.${stage}`),
    icon: applicationStatusIcon[stage],
    count: counts[stage] ?? 0,
    active: statusFilter.value === stage,
  }));
});
function toggleStage(stage: ApplicationStatus) {
  statusFilter.value = statusFilter.value === stage
    ? ALL
    : stage;
}
const statusItems = computed<SelectMenuItem[]>(() => {
  const counts = data.value?.counts ?? {};
  return [
    {
      label: t("applications.list.allStatuses"),
      value: ALL,
    },
    ...applicationStatusSchema.options.map(value => ({
      label: `${t(`applications.statuses.${value}`)} (${counts[value] ?? 0})`,
      value,
    })),
  ];
});
/** Whole rows are kept, so applications chosen on another page can still be decided. */
const chosen = ref<Record<string, ApplicationSummary>>({});
const selection = computed<Record<string, boolean>>({
  get: () => Object.fromEntries(Object.keys(chosen.value).map(id => [id, true])),
  set: (value) => {
    const known = {
      ...chosen.value,
      ...Object.fromEntries(rows.value.map(row => [row.id, row])),
    };
    chosen.value = Object.fromEntries(Object.keys(value).flatMap(id => value[id] && known[id]
      ? [
          [id, known[id]],
        ]
      : []));
  },
});
const bulkOpen = ref<boolean>(false);
function openApplication(_event: Event, row: { original: ApplicationSummary }) {
  void navigateTo(localePath(`/applications/${row.original.id}`));
}
/** Stays the same while the job runs, though the choice is emptied when it is done. */
const bulkApplications = ref<ApplicationSummary[]>([]);
watch(bulkOpen, (value) => {
  if (value) bulkApplications.value = Object.values(chosen.value);
});
async function onDecided() {
  chosen.value = {};
  await refresh();
}

const columns = computed<TableColumn<ApplicationSummary>[]>(() => [
  ...(can("admissions.manage")
    ? [
        createSelectColumn<ApplicationSummary>({
          all: t("common.table.selectAll"),
          one: item => t("common.table.selectOne", { name: `${item.first_name} ${item.last_name}` }),
        }),
      ]
    : []),
  {
    id: "child",
    accessorFn: item => `${item.first_name} ${item.last_name}`,
    header: header(t("applications.list.child")),
  },
  {
    accessorKey: "level_name",
    id: "level",
    header: header(terms.value.level),
  },
  {
    id: "guardian",
    accessorFn: item => item.guardian_name,
    header: header(t("applications.list.guardian")),
  },
  {
    id: "received",
    accessorFn: item => item.submitted_at,
    header: header(t("applications.list.received")),
  },
  {
    id: "status",
    accessorFn: item => t(`applications.statuses.${item.status}`),
    header: header(t("common.status")),
  },
]);

const formIntakes = computed(() => intakes.value.filter(item => item.status !== "draft").map(item => ({
  id: item.id,
  label: item.name,
  country: institution.country_code,
  levelTerm: institution.level_term,
  levels: item.levels,
})));

async function add(input: SubmitApplicationInput) {
  const result = await run(() => $fetch("/api/applications", {
    method: "POST",
    body: { ...input, institution_id: institution.id },
  }));
  if (result) {
    formOpen.value = false;
    await refresh();
  }
}
</script>

<template>
  <div class="space-y-5">
    <div
      v-if="intakes.length > 0 && !error"
      class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6"
    >
      <UButton
        v-for="step in pipeline"
        :key="step.stage"
        color="neutral"
        variant="ghost"
        :aria-pressed="step.active"
        class="h-auto flex-col items-start gap-1.5 rounded-lg border p-3.5 text-left transition-colors"
        :class="step.active
          ? 'border-primary bg-primary/8 hover:bg-primary/10'
          : 'border-default bg-default hover:bg-muted/50'"
        @click="toggleStage(step.stage)"
      >
        <div class="flex w-full items-center justify-between gap-2">
          <UIcon
            :name="step.icon"
            class="size-4 shrink-0"
            :class="step.active ? 'text-primary' : 'text-muted'"
          />

          <span
            class="text-lg font-semibold leading-none tabular-nums"
            :class="step.active ? 'text-primary' : 'text-highlighted'"
          >
            {{ step.count }}
          </span>
        </div>

        <span
          class="w-full truncate text-xs font-medium"
          :class="step.active ? 'text-highlighted' : 'text-muted'"
        >
          {{ step.label }}
        </span>
      </UButton>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex w-full flex-wrap gap-2 sm:w-auto">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          :placeholder="t('applications.list.search')"
          :aria-label="t('applications.list.search')"
          class="w-full sm:w-72"
        />

        <USelectMenu
          v-model="intakeFilter"
          :items="intakeItems"
          value-key="value"
          :aria-label="t('applications.form.intake')"
          class="w-full sm:w-48"
        />

        <USelectMenu
          v-model="statusFilter"
          :items="statusItems"
          value-key="value"
          :aria-label="t('common.status')"
          class="w-full sm:w-48"
        />
      </div>

      <UButton
        v-if="can('admissions.manage') && formIntakes.length > 0"
        :label="t('applications.list.add')"
        icon="i-lucide-plus"
        @click="formOpen = true"
      />
    </div>

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="4"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('applications.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="intakeData && intakes.length === 0"
        key="no-intake"
        icon="i-lucide-users-round"
        :title="t('applications.intakes.empty.title')"
        :description="t('applications.intakes.empty.description')"
        :actions="can('admissions.manage')
          ? [{ label: t('applications.intakes.create'), to: localePath('/applications/intakes'), icon: 'i-lucide-door-open' }]
          : []"
        class="surface py-16"
      />

      <AppDataTable
        v-else
        key="table"
        v-model:page="page"
        v-model:sorting="sorting"
        v-model:row-selection="selection"
        :data="rows"
        :columns="columns"
        :loading="updating"
        :total="total"
        loaded
        :page-size="LIST_PAGE"
        :get-row-id="(item: ApplicationSummary) => item.id"
        @select="openApplication"
      >
        <template #empty>
          <AppEmpty
            icon="i-lucide-inbox"
            :title="t('applications.list.empty')"
          />
        </template>

        <template #child-cell="{ row }">
          <ULink
            :to="localePath(`/applications/${row.original.id}`)"
            class="block font-medium text-highlighted"
          >
            {{ row.original.first_name }} {{ row.original.last_name }}
          </ULink>

          <span class="text-muted tabular-nums">{{ row.original.reference }}</span>
        </template>

        <template #level-cell="{ row }">
          <span class="block text-default">{{ row.original.level_name }}</span>

          <span class="text-muted">{{ row.original.intake_name }}</span>
        </template>

        <template #guardian-cell="{ row }">
          <span class="block text-default">{{ row.original.guardian_name }}</span>

          <span class="text-muted tabular-nums">{{ row.original.guardian_phone }}</span>
        </template>

        <template #received-cell="{ row }">
          {{ formatDay(row.original.submitted_at.slice(0, 10), locale) }}
        </template>

        <template #status-cell="{ row }">
          <UBadge
            :label="t(`applications.statuses.${row.original.status}`)"
            :color="applicationStatusColor[row.original.status]"
            variant="subtle"
          />
        </template>
      </AppDataTable>
    </div>

    <AppSelectionBar
      :count="Object.keys(chosen).length"
      @clear="chosen = {}"
    >
      <UButton
        :label="t('applications.bulk.action')"
        icon="i-lucide-send"
        size="sm"
        @click="bulkOpen = true"
      />
    </AppSelectionBar>

    <ApplicationsBulkDecisionForm
      v-model:open="bulkOpen"
      :applications="bulkApplications"
      :institution="institution"
      @saved="onDecided"
    />

    <UModal
      v-model:open="formOpen"
      :title="t('applications.list.add')"
      :description="t('applications.list.addDescription')"
      :ui="{ content: 'sm:max-w-3xl' }"
    >
      <template #body>
        <ApplicationsForm
          :intakes="formIntakes"
          :submit-label="t('applications.list.save')"
          :pending="pending"
          @submit="add"
        />
      </template>
    </UModal>
  </div>
</template>
