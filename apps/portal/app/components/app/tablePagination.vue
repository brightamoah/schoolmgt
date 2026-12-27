<script lang="ts" setup>
const { total, pageSize = 10, selected = 0 } = defineProps<{
  /** Every row, not just the ones on this page. */
  total: number;
  pageSize?: number;
  /** How many rows are ticked, for tables where people choose rows. */
  selected?: number;
}>();

const page = defineModel<number>("page", { default: 1 });
const { t } = useI18n();
const { isCompact } = useScreen();

const label = computed<string>(() => {
  if (selected > 0) return t("common.table.selected", { count: selected, total });
  if (total === 0) return t("common.table.empty");
  return t("common.table.range", {
    from: (page.value - 1) * pageSize + 1,
    to: Math.min(page.value * pageSize, total),
    total,
  });
});
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-3 border-t border-muted px-4 py-3 print:hidden">
    <p
      class="text-xs text-muted tabular-nums sm:text-sm"
      aria-live="polite"
    >
      {{ label }}
    </p>

    <UPagination
      v-if="total > pageSize"
      v-model:page="page"
      :total="total"
      :items-per-page="pageSize"
      :sibling-count="isCompact ? 0 : 1"
      :show-edges="!isCompact"
      size="sm"
    />
  </div>
</template>
