<script lang="ts" setup>
/** The grip of an entry in `<FormSortableList>`. Arrow keys move the entry without a mouse. */
const { index, count, disabled = false, axis = "vertical", size = "sm" } = defineProps<{
  index: number;
  count: number;
  disabled?: boolean;
  axis?: "vertical" | "horizontal";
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

function onKeydown(event: KeyboardEvent) {
  if (axis === "horizontal") {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      void move(event, -1);
    }
    else if (event.key === "ArrowRight") {
      event.preventDefault();
      void move(event, 1);
    }
    return;
  }
  if (event.key === "ArrowUp") {
    event.preventDefault();
    void move(event, -1);
  }
  else if (event.key === "ArrowDown") {
    event.preventDefault();
    void move(event, 1);
  }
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
