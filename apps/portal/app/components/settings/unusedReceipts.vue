<script lang="ts" setup>
import type { NamedUnusedReceipts } from "@athena/contracts";
import type { TableColumn } from "@nuxt/ui";

/** Receipt numbers without a payment: why the receipts have gaps. Only there when there are any. */
const { institutionId } = defineProps<{ institutionId: string }>();

const { t, locale } = useI18n();

const { data, error, refresh } = useCachedFetch<{ data: NamedUnusedReceipts }>("/api/fees/receipts/unused", {
  key: () => `unused-receipts-${institutionId}`,
  query: computed(() => ({ institution_id: institutionId })),
});
const rows = computed<NamedUnusedReceipts>(() => data.value?.data ?? []);

const columns = computed<TableColumn<NamedUnusedReceipts[number]>[]>(() => [
  {
    accessorKey: "user_name",
    header: t("settings.numbering.unused.person"),
  },
  {
    accessorKey: "reserved_on",
    header: t("settings.numbering.unused.since"),
  },
  {
    accessorKey: "numbers",
    header: t("settings.numbering.unused.numbers"),
  },
  {
    accessorKey: "state",
    header: t("common.status"),
  },
]);
</script>

<template>
  <section
    v-if="error || rows.length > 0"
    class="space-y-4"
  >
    <UPageCard
      variant="naked"
      :title="t('settings.numbering.unused.title')"
      :description="t('settings.numbering.unused.description')"
    />

    <AppLoadError
      v-if="error"
      :title="t('settings.numbering.unused.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <AppDataTable
      v-else
      :data="rows"
      :columns="columns"
    >
      <template #user_name-cell="{ row }">
        <span class="font-medium text-highlighted">{{ row.original.user_name ?? t("settings.numbering.unused.left") }}</span>
      </template>

      <template #reserved_on-cell="{ row }">
        {{ formatDay(row.original.reserved_on, locale) }}
      </template>

      <template #numbers-cell="{ row }">
        <span class="block max-w-md whitespace-normal break-words tabular-nums text-default">{{ row.original.numbers.join(", ") }}</span>
      </template>

      <template #state-cell="{ row }">
        <UBadge
          :label="t(`settings.numbering.unused.states.${row.original.state}`)"
          :color="row.original.state === 'held' ? 'info' : 'neutral'"
          variant="subtle"
          size="sm"
        />
      </template>
    </AppDataTable>
  </section>
</template>
