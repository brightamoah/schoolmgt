<script lang="ts" setup>
/** The grip of an entry in `<FormSortableList>`. Arrow keys move the entry without a mouse. */
const { index, count, disabled = false, axis = "vertical", size = "sm" } = defineProps<{
  index: number;
  count: number;
  disabled?: boolean;
  /** `both` for a grid, where the next entry is beside or below. */
  axis?: "vertical" | "horizontal" | "both";
  size?: "xs" | "sm";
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

const KEYS = {
  vertical: { ArrowUp: -1, ArrowDown: 1 },
  horizontal: { ArrowLeft: -1, ArrowRight: 1 },
  both: {
    ArrowUp: -1,
    ArrowLeft: -1,
    ArrowDown: 1,
    ArrowRight: 1,
  },
} as const;

function onKeydown(event: KeyboardEvent) {
  const offset = (KEYS[axis] as Record<string, -1 | 1 | undefined>)[event.key];
  if (!offset) return;
  event.preventDefault();
  void move(event, offset);
}
</script>

<template>
  <UButton
    data-drag-handle
    icon="i-lucide-grip-vertical"
    color="neutral"
    variant="ghost"
    :size="size"
    square
    :disabled="disabled || count < 2"
    :aria-label="t('common.reorder')"
    :title="t('common.reorder')"
    class="cursor-grab touch-none text-dimmed active:cursor-grabbing"
    @keydown="onKeydown"
  />
</template>
