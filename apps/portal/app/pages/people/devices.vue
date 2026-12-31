<script lang="ts" setup>
import type { MemberDevice, RefusedChange } from "@athena/contracts";
import type { DropdownMenuItem, TableColumn } from "@nuxt/ui";
import { UButton } from "#components";

definePageMeta({
  middleware: ["auth", "permission"],
  permission: "people.manage",
});

const { t, locale } = useI18n();
const confirm = useConfirm();
const { run } = useApiAction();

const { data, status, error, refresh } = useCachedFetch<{ data: MemberDevice[] }>("/api/people/devices", {
  key: "people-devices",
});
const { data: refusedData, status: refusedStatus, error: refusedError, refresh: refreshRefused } = useCachedFetch<{ data: RefusedChange[] }>("/api/people/devices/refused", {
  key: "people-devices-refused",
});
const devices = computed<MemberDevice[]>(() => data.value?.data ?? []);
const refused = computed<RefusedChange[]>(() => refusedData.value?.data ?? []);

function deviceName({ user_agent }: MemberDevice): string {
  const { browser, os } = describeDevice(user_agent);
  return [browser, os].filter(Boolean).join(" · ") || t("settings.sessions.unknownDevice");
}

const states = {
  active: { color: "success", label: "people.devices.states.active" },
  clearing: { color: "warning", label: "people.devices.states.clearing" },
  cleared: { color: "neutral", label: "people.devices.states.cleared" },
} as const;

async function clear(device: MemberDevice) {
  const confirmed = await confirm({
    type: "delete",
    title: t("people.devices.clear.title", { name: device.user_name }),
    description: t("people.devices.clear.description"),
    details: [
      {
        label: t("people.devices.columns.device"),
        value: deviceName(device),
      },
    ],
    confirmLabel: t("people.devices.clear.action"),
  });
  if (!confirmed) return;
  if (await run(() => $fetch(`/api/people/devices/${device.id}`, { method: "DELETE" }))) await refresh();
}

async function setHealth(device: MemberDevice, health: boolean) {
  const confirmed = await confirm({
    type: "warning",
    title: t(`people.devices.${health
      ? "allow"
      : "stop"}.title`, { name: device.user_name }),
    description: t(`people.devices.${health
      ? "allow"
      : "stop"}.description`),
    details: [
      {
        label: t("people.devices.columns.device"),
        value: deviceName(device),
      },
    ],
    confirmLabel: t(`people.devices.${health
      ? "allow"
      : "stop"}.action`),
  });
  if (!confirmed) return;
  if (await run(() => $fetch(`/api/people/devices/${device.id}`, {
    method: "PUT",
    body: { health },
  }))) {
    await refresh();
  }
}

function actions(device: MemberDevice): DropdownMenuItem[][] {
  if (device.state !== "active") return [];
  return [
    ...(device.sees_health
      ? [
          [
            {
              label: t(device.health_approved
                ? "people.devices.stop.action"
                : "people.devices.allow.action"),
              icon: "i-lucide-heart-pulse",
              onSelect: () => void setHealth(device, !device.health_approved),
            },
          ],
        ]
      : []),
    [
      {
        label: t("people.devices.clear.action"),
        icon: "i-lucide-trash-2",
        color: "error" as const,
        onSelect: () => void clear(device),
      },
    ],
  ];
}

const columns = computed<TableColumn<MemberDevice>[]>(() => [
  {
    accessorKey: "user_name",
    header: createSortableHeader(t("people.devices.columns.person"), UButton, { size: "sm" }),
  },
  {
    id: "device",
    accessorFn: deviceName,
    header: t("people.devices.columns.device"),
  },
  {
    accessorKey: "last_seen_at",
    header: createSortableHeader(t("people.devices.columns.lastSeen"), UButton, { size: "sm" }),
    cell: ({ row }) => formatDateTime(row.original.last_seen_at, locale.value),
  },
  {
    accessorKey: "state",
    header: t("people.devices.columns.state"),
  },
  createActionsColumn(t("common.more"), row => actions(row)),
]);

const refusedColumns = computed<TableColumn<RefusedChange>[]>(() => [
  {
    accessorKey: "user_name",
    header: createSortableHeader(t("people.devices.columns.person"), UButton, { size: "sm" }),
  },
  {
    accessorKey: "name",
    header: t("people.devices.columns.change"),
  },
  {
    accessorKey: "reason",
    header: t("people.devices.columns.reason"),
  },
  {
    accessorKey: "made_at",
    header: createSortableHeader(t("people.devices.columns.madeAt"), UButton, { size: "sm" }),
    cell: ({ row }) => formatDateTime(row.original.made_at, locale.value),
  },
  {
    id: "outcome",
    accessorFn: row => row.outcome ?? "open",
    header: t("people.devices.columns.outcome"),
  },
]);
const outcomes = {
  open: "error",
  sent: "success",
  discarded: "neutral",
} as const;
</script>

<template>
  <div class="space-y-12">
    <section class="space-y-4">
      <UPageCard
        variant="naked"
        :title="t('people.devices.title')"
        :description="t('people.devices.description')"
      />

      <AppLoadError
        v-if="error && !data"
        :title="t('people.devices.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <SettingsSkeleton
        v-else-if="status === 'pending' && !data"
        :rows="4"
      />

      <AppEmpty
        v-else-if="devices.length === 0"
        icon="i-lucide-monitor-smartphone"
        :title="t('people.devices.empty.title')"
        :description="t('people.devices.empty.description')"
        class="surface py-12"
      />

      <AppDataTable
        v-else
        :data="devices"
        :columns="columns"
      >
        <template #user_name-cell="{ row }">
          <span class="font-medium text-highlighted">{{ row.original.user_name }}</span>
        </template>

        <template #state-cell="{ row }">
          <span class="flex flex-wrap gap-1.5">
            <UBadge
              :label="t(states[row.original.state].label)"
              :color="states[row.original.state].color"
              variant="subtle"
              size="sm"
            />

            <UBadge
              v-if="row.original.health_approved && row.original.state === 'active'"
              :label="t('people.devices.healthAllowed')"
              color="info"
              variant="subtle"
              size="sm"
            />
          </span>
        </template>
      </AppDataTable>
    </section>

    <section class="space-y-4">
      <UPageCard
        variant="naked"
        :title="t('people.devices.refused.title')"
        :description="t('people.devices.refused.description')"
      />

      <AppLoadError
        v-if="refusedError && !refusedData"
        :title="t('people.devices.refused.loadError')"
        :error="refusedError"
        @retry="refreshRefused()"
      />

      <SettingsSkeleton
        v-else-if="refusedStatus === 'pending' && !refusedData"
        :rows="3"
      />

      <AppEmpty
        v-else-if="refused.length === 0"
        icon="i-lucide-circle-check"
        :title="t('people.devices.refused.empty.title')"
        :description="t('people.devices.refused.empty.description')"
        class="surface py-12"
      />

      <AppDataTable
        v-else
        :data="refused"
        :columns="refusedColumns"
      >
        <template #name-cell="{ row }">
          <span class="font-medium text-highlighted">{{ row.original.name }}</span>
        </template>

        <template #outcome-cell="{ row }">
          <UBadge
            :label="t(`people.devices.outcomes.${row.original.outcome ?? 'open'}`)"
            :color="outcomes[row.original.outcome ?? 'open']"
            variant="subtle"
            size="sm"
          />
        </template>
      </AppDataTable>
    </section>
  </div>
</template>
