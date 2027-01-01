<script lang="ts" setup>
import type { RequestBox, RequestSetup, StaffRequest } from "@athena/contracts";
import type { TableColumn, TabsItem } from "@nuxt/ui";
import type { RequestQueued } from "~/composables/useOffline";
import { UButton } from "#components";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth", "permission"],
  permission: "organisation.view",
  pageTitle: "requests.title",
  pageDescription: "requests.description",
  pageWidth: "xl",
});

const { t, locale } = useI18n();
const route = useRoute();
const { can } = usePermissions();
const { online, requestsOf, discard } = useOffline();
const confirm = useConfirm();
const localePath = useLocalePath();
const { current, loading: schoolLoading } = useCurrentInstitution();
const institutionId = computed<string | undefined>(() => current.value?.id);
const money = useMoney(() => current.value?.currency ?? "GHS");

const box = ref<RequestBox>(route.query.box === "decide" || route.query.open
  ? "decide"
  : "mine");
const { data, status, error, refresh } = useCachedFetch<{ data: StaffRequest[] }>("/api/requests", {
  key: () => `requests-${institutionId.value}-${box.value}`,
  query: { institution_id: institutionId, box },
  immediate: Boolean(institutionId.value),
});
const { data: setup, refresh: refreshSetup } = useCachedFetch<{ data: RequestSetup }>("/api/requests/setup", {
  key: () => `requests-setup-${institutionId.value}`,
  query: { institution_id: institutionId },
  immediate: Boolean(institutionId.value),
});
useWhenSchoolKnown(institutionId, [refresh, refreshSetup]);
const requests = computed<StaffRequest[]>(() => data.value?.data ?? []);
const types = computed(() => setup.value?.data.types ?? []);
const loading = computed<boolean>(() => schoolLoading.value || (status.value === "pending" && !data.value));

const boxes = computed<TabsItem[]>(() => (["mine", "decide", "all"] as const)
  .filter(value => value !== "all" || can("requests.manage"))
  .map(value => ({
    value,
    label: t(`requests.boxes.${value}`),
  })));

/** Written on this device; the school does not have them yet. */
const unsent = computed<RequestQueued[]>(() =>
  requestsOf(["staff_request"]).filter(({ payload }) => payload.institution_id === institutionId.value));
watch(() => unsent.value.length, (now, before) => {
  if (now < before) void refresh();
});
const formOpen = ref<boolean>(false);
const correcting = ref<RequestQueued | null>(null);
function write(change: RequestQueued | null = null) {
  correcting.value = change;
  formOpen.value = true;
}
async function discardUnsent(change: RequestQueued) {
  const confirmed = await confirm({
    type: "delete",
    title: t("offline.discard.title"),
    description: t("offline.discard.request"),
    confirmLabel: t("offline.discard.action"),
  });
  if (confirmed) await discard(change.id);
}

const selected = ref<StaffRequest | null>(null);
const detailsOpen = ref<boolean>(false);
function show(request: StaffRequest) {
  selected.value = request;
  detailsOpen.value = true;
}
async function changed(request: StaffRequest) {
  selected.value = request;
  await refresh();
}

// The link in an email names the request.
onMounted(async () => {
  const id = String(route.query.open ?? "");
  if (!/^[\da-f-]{36}$/.test(id)) return;
  const found = await $fetch<{ data: StaffRequest }>(`/api/requests/${id}`).catch(() => null);
  if (found) show(found.data);
});

const standInOpen = ref<boolean>(false);

const columns = computed<TableColumn<StaffRequest>[]>(() => [
  {
    accessorKey: "title",
    header: createSortableHeader(t("requests.columns.title"), UButton, { size: "sm" }),
  },
  ...(box.value === "mine"
    ? []
    : [
        {
          accessorKey: "requester_name",
          header: createSortableHeader(t("requests.columns.from"), UButton, { size: "sm" }),
        } satisfies TableColumn<StaffRequest>,
      ]),
  {
    id: "amount",
    accessorFn: row => row.amount_minor ?? 0,
    header: t("requests.columns.amount"),
    cell: ({ row }) => row.original.amount_minor === null
      ? "—"
      : money(row.original.amount_minor),
  },
  {
    accessorKey: "created_at",
    header: createSortableHeader(t("requests.columns.sent"), UButton, { size: "sm" }),
    cell: ({ row }) => formatDate(row.original.created_at, locale.value),
  },
  {
    accessorKey: "status",
    header: t("common.status"),
  },
]);
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <UTabs
        v-model="box"
        :items="boxes"
        :content="false"
        size="sm"
        class="w-full sm:w-auto"
      />

      <div class="flex flex-wrap gap-2">
        <UButton
          :label="t('requests.standIn.open')"
          icon="i-lucide-plane"
          color="neutral"
          variant="outline"
          :disabled="!online"
          @click="standInOpen = true"
        />

        <UButton
          :label="t('requests.new')"
          icon="i-lucide-plus"
          :disabled="types.length === 0"
          @click="write()"
        />
      </div>
    </div>

    <section
      v-if="box === 'mine' && unsent.length > 0"
      class="space-y-3"
    >
      <h2 class="text-base font-semibold text-highlighted">
        {{ t("learners.offline.unsent") }}
      </h2>

      <ul class="divide-y divide-default surface">
        <li
          v-for="change in unsent"
          :key="change.id"
          class="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5"
        >
          <div class="min-w-0 flex-1 basis-48">
            <p class="break-words font-medium text-highlighted">
              {{ change.payload.name }}
            </p>

            <p class="text-sm text-muted">
              {{ change.problem?.description ?? change.payload.detail }}
            </p>
          </div>

          <div class="flex items-center gap-2">
            <UBadge
              :label="t(unsentUi[change.state].label)"
              :color="unsentUi[change.state].color"
              variant="subtle"
              size="sm"
            />

            <UButton
              icon="i-lucide-pencil"
              color="neutral"
              variant="ghost"
              size="sm"
              :aria-label="t('offline.changes.correct')"
              @click="write(change)"
            />

            <UButton
              icon="i-lucide-trash-2"
              color="error"
              variant="ghost"
              size="sm"
              :aria-label="t('offline.discard.action')"
              @click="discardUnsent(change)"
            />
          </div>
        </li>
      </ul>
    </section>

    <AppLoadError
      v-if="error && !data"
      :title="t('requests.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <SettingsSkeleton
      v-else-if="loading"
      :rows="5"
    />

    <AppEmpty
      v-else-if="requests.length === 0"
      icon="i-lucide-clipboard-pen"
      :title="t(`requests.empty.${box}`)"
      :description="types.length === 0 && setup
        ? t(can('requests.manage') ? 'requests.empty.noTypesAdmin' : 'requests.empty.noTypes')
        : t('requests.empty.description')"
      class="surface py-16"
    >
      <UButton
        v-if="types.length === 0 && setup && can('requests.manage')"
        :label="t('requests.empty.setup')"
        :to="localePath('/settings/requests')"
        color="neutral"
        variant="outline"
      />
    </AppEmpty>

    <AppDataTable
      v-else
      :data="requests"
      :columns="columns"
      @select="(_: Event, row: { original: StaffRequest }) => show(row.original)"
    >
      <template #title-cell="{ row }">
        <p class="break-words font-medium text-highlighted">
          {{ row.original.title }}
        </p>

        <p class="text-sm text-muted">
          {{ row.original.type_name }}
        </p>
      </template>

      <template #status-cell="{ row }">
        <UBadge
          :label="t(`requests.statuses.${row.original.status}`)"
          :color="requestStatusColor[row.original.status]"
          variant="subtle"
          size="sm"
        />

        <p
          v-if="openStep(row.original)"
          class="mt-1 text-xs text-muted"
        >
          {{ stepName(openStep(row.original)!, t) }}
        </p>
      </template>
    </AppDataTable>

    <template v-if="current">
      <RequestsForm
        v-model:open="formOpen"
        :institution="current"
        :types="types"
        :unsent="correcting"
        @sent="refresh()"
      />

      <RequestsDetails
        v-if="selected"
        v-model:open="detailsOpen"
        :request="selected"
        :institution="current"
        @changed="changed"
      />
    </template>

    <RequestsStandIn
      v-if="standInOpen"
      v-model:open="standInOpen"
    />
  </div>
</template>
