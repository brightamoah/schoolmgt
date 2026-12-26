<script lang="ts" setup>
/** The grip of an entry in `<FormSortableList>`. Arrow keys move the entry without a mouse. */
const { index, count, disabled = false } = defineProps<{
  index: number;
  count: number;
  disabled?: boolean;
}>();

const emit = defineEmits<{ move: [from: number, to: number] }>();

const { t } = useI18n();

async function move(event: KeyboardEvent, offset: -1 | 1) {
  const target = index + offset;
  if (disabled || target < 0 || target >= count) return;

  const handle = event.currentTarget as HTMLElement;
  emit("move", index, target);
  // Moving an element in the page drops its focus.
  await nextTick();
  handle.focus();
}
</script>

<template>
  <UButton
    data-drag-handle
    icon="i-lucide-grip-vertical"
    color="neutral"
    variant="ghost"
    size="sm"
    square
    :disabled="disabled || count < 2"
    :aria-label="t('common.reorder')"
    :title="t('common.reorder')"
    class="cursor-grab touch-none text-dimmed active:cursor-grabbing"
    @keydown.up.prevent="move($event, -1)"
    @keydown.down.prevent="move($event, 1)"
  />
</template>
