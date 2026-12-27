<script lang="ts" setup>
/** What can be done with the chosen rows of a table. The buttons go in the slot. */
const { count } = defineProps<{ count: number }>();
const emit = defineEmits<{ clear: [] }>();

const { t } = useI18n();
</script>

<template>
  <div
    v-if="count > 0"
    class="sticky bottom-4 z-10 flex flex-wrap items-center gap-2 surface px-4 py-3 animate-rise"
  >
    <p
      class="text-sm font-medium text-highlighted"
      aria-live="polite"
    >
      {{ t("common.table.selected", { count }, count) }}
    </p>

    <UButton
      :label="t('common.table.clearSelection')"
      color="neutral"
      variant="link"
      size="sm"
      class="me-auto"
      @click="emit('clear')"
    />

    <slot />
  </div>
</template>
