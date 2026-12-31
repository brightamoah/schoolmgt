<script lang="ts" setup>
import type { AuditArea, AuditEvent, AuditExportResponse, AuditListResponse, StaffOption } from "@athena/contracts";
import type { SelectMenuItem, TableColumn } from "@nuxt/ui";
import { AUDIT_EXPORT_LIMIT, auditAreaSchema } from "@athena/contracts";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth", "permission"],
  permission: "audit.view",
  everySchool: true,
  pageTitle: "audit.title",
  pageDescription: "audit.description",
  pageWidth: "xl",
});

const { t, te, locale } = useI18n();
const { show } = useServerToast();
const { run, pending: exporting } = useApiAction();

const PAGE_SIZE = 50;
const ALL = "all";

const area = ref<AuditArea | typeof ALL>(ALL);
const actor = ref<string>(ALL);
const from = ref<string>("");
const to = ref<string>("");
const page = ref<number>(1);

const filters = computed(() => ({
  area: area.value === ALL
    ? undefined
    : area.value,
  actor_user_id: actor.value === ALL
    ? undefined
    : actor.value,
  from: from.value || undefined,
  to: to.value || undefined,
}));
watch(filters, () => {
  page.value = 1;
});
const filtered = computed<boolean>(() => Object.values(filters.value).some(Boolean));

const { data, status, error, refresh } = useCachedFetch<AuditListResponse>("/api/audit", {
  key: () => `audit-${JSON.stringify(filters.value)}-${page.value}`,
  query: computed(() => ({ ...filters.value, page: page.value, page_size: PAGE_SIZE })),
  keepWithin: () => JSON.stringify(filters.value),
});
const events = computed<AuditEvent[]>(() => data.value?.data ?? []);
const total = computed<number>(() => data.value?.meta.total ?? 0);

const { data: staffData } = useCachedFetch<{ data: StaffOption[] }>("/api/academics/staff", {
  key: "academic-staff",
});
const actorItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("audit.everyone"),
    value: ALL,
  },
  ...(staffData.value?.data ?? []).map(person => ({
    label: person.name,
    value: person.user_id,
    avatar: personAvatar(person.user_id, person.name),
  })),
]);
const areaItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("audit.allAreas"),
    value: ALL,
  },
  ...auditAreaSchema.options.map(value => ({
    label: t(`audit.areas.${value}`),
    value,
  })),
]);

const columns = computed<TableColumn<AuditEvent>[]>(() => [
  {
    accessorKey: "created_at",
    header: t("audit.columns.when"),
  },
  {
    accessorKey: "actor_name",
    header: t("audit.columns.who"),
  },
  {
    accessorKey: "action",
    header: t("audit.columns.what"),
  },
  {
    accessorKey: "area",
    header: t("audit.columns.area"),
  },
  {
    accessorKey: "ip",
    header: t("audit.columns.address"),
  },
]);

/** An action retired in a later version keeps its raw name instead of disappearing. */
function actionLabel(event: AuditEvent): string {
  return te(`audit.actions.${event.action}`)
    ? t(`audit.actions.${event.action}`)
    : event.action;
}
function when(event: AuditEvent): string {
  return formatDateTime(event.created_at, locale.value);
}
function who(event: AuditEvent): string {
  return event.actor_name || t("audit.noActor");
}

const detailsOpen = ref<boolean>(false);
const shown = ref<AuditEvent | null>(null);
function showEvent(event: AuditEvent) {
  shown.value = event;
  detailsOpen.value = true;
}
const facts = computed(() => shown.value
  ? [
      {
        label: t("audit.columns.when"),
        value: when(shown.value),
      },
      {
        label: t("audit.columns.who"),
        value: who(shown.value),
      },
      {
        label: t("audit.columns.record"),
        value: shown.value.subject_label ?? "–",
      },
      {
        label: t("audit.columns.area"),
        value: t(`audit.areas.${shown.value.area}`),
      },
      {
        label: t("audit.columns.address"),
        value: shown.value.ip ?? "–",
      },
      {
        label: t("audit.columns.recordId"),
        value: shown.value.subject_id ?? "–",
      },
    ]
  : []);

function clearFilters() {
  area.value = ALL;
  actor.value = ALL;
  from.value = "";
  to.value = "";
}

async function exportCsv() {
  const result = await run(() => $fetch<AuditExportResponse>("/api/audit/export", { query: filters.value }));
  if (!result) return;
  downloadText(toCsv([
    [
      t("audit.columns.when"),
      t("audit.columns.who"),
      t("audit.columns.what"),
      t("audit.columns.record"),
      t("audit.columns.area"),
      t("audit.columns.address"),
    ],
    ...result.data.map(event => [
      event.created_at,
      who(event),
      actionLabel(event),
      event.subject_label ?? "",
      t(`audit.areas.${event.area}`),
      event.ip ?? "",
    ]),
  ]), `audit-${todayIsoDate()}.csv`, "text/csv;charset=utf-8");
  if (result.data.length === AUDIT_EXPORT_LIMIT) {
    show({
      kind: "warning",
      title: t("audit.exportLimitTitle"),
      description: t("audit.exportLimit", { count: AUDIT_EXPORT_LIMIT }),
    });
  }
}
</script>

<template>
  <div class="space-y-5">
    <div class="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto]">
      <UFormField :label="t('audit.columns.who')">
        <USelectMenu
          v-model="actor"
          :items="actorItems"
          :avatar="chosenAvatar(actorItems, actor)"
          value-key="value"
          class="w-full"
        />
      </UFormField>

      <UFormField :label="t('audit.columns.area')">
        <USelectMenu
          v-model="area"
          :items="areaItems"
          value-key="value"
          class="w-full"
        />
      </UFormField>

      <UFormField :label="t('audit.from')">
        <FormDatePicker
          v-model="from"
          :max="to || undefined"
          clearable
        />
      </UFormField>

      <UFormField :label="t('audit.to')">
        <FormDatePicker
          v-model="to"
          :min="from || undefined"
          clearable
        />
      </UFormField>

      <UButton
        :label="t('audit.export')"
        icon="i-lucide-download"
        color="neutral"
        variant="outline"
        :loading="exporting"
        :disabled="total === 0"
        class="w-fit"
        @click="exportCsv"
      />
    </div>

    <AppLoadError
      v-if="error"
      :title="t('audit.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <SettingsSkeleton
      v-else-if="status === 'pending' && !data"
      :rows="8"
    />

    <AppDataTable
      v-else
      v-model:page="page"
      :data="events"
      :columns="columns"
      :loading="status === 'pending'"
      :total="total"
      :page-size="PAGE_SIZE"
      @select="(_: Event, row: { original: AuditEvent }) => showEvent(row.original)"
    >
      <template #empty>
        <AppEmpty
          icon="i-lucide-scroll-text"
          :title="filtered ? t('audit.noMatch') : t('audit.empty')"
          :actions="filtered ? [{ label: t('audit.clearFilters'), color: 'neutral', variant: 'outline', onClick: clearFilters }] : []"
        />
      </template>

      <template #created_at-cell="{ row }">
        <span class="whitespace-nowrap text-muted tabular-nums">{{ when(row.original) }}</span>
      </template>

      <template #actor_name-cell="{ row }">
        <span :class="row.original.actor_name ? 'text-highlighted' : 'text-dimmed'">{{ who(row.original) }}</span>
      </template>

      <template #action-cell="{ row }">
        <p class="text-highlighted">
          {{ actionLabel(row.original) }}
        </p>

        <p
          v-if="row.original.subject_label"
          class="max-w-80 truncate text-xs text-muted"
        >
          {{ row.original.subject_label }}
        </p>
      </template>

      <template #area-cell="{ row }">
        <span class="text-muted">{{ t(`audit.areas.${row.original.area}`) }}</span>
      </template>

      <template #ip-cell="{ row }">
        <span class="text-xs text-dimmed tabular-nums">{{ row.original.ip ?? "–" }}</span>
      </template>
    </AppDataTable>

    <USlideover
      v-model:open="detailsOpen"
      :title="shown ? actionLabel(shown) : ''"
      :description="t('audit.details')"
    >
      <template #body>
        <dl class="space-y-5">
          <div
            v-for="fact in facts"
            :key="fact.label"
          >
            <dt class="text-sm text-muted">
              {{ fact.label }}
            </dt>

            <dd class="font-medium break-words text-highlighted">
              {{ fact.value }}
            </dd>
          </div>
        </dl>
      </template>
    </USlideover>
  </div>
</template>
