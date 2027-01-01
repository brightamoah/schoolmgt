<script lang="ts" setup>
/**
 * Drag and drop for a list whose order is saved (Nuxt UI has no sortable list). Entries carry
 * `data-sortable` and contain a `<FormDragHandle>`. The parent changes the order on `move`.
 *
 * When `group` is set, a `palette` list can drag entries carrying `data-drag-value` into a target
 * list with the same `group`, which removes the cloned node and emits `add(value, index)`.
 *
 * Mark a heading inside an entry with `data-drag-hide` to leave it behind while dragging.
 * Do not add `v-auto-animate` to it: Sortable animates the entries itself.
 */
import type Sortable from "sortablejs";

const {
  as = "ul",
  disabled = false,
  group,
  palette = false,
  wholeItem = false,
} = defineProps<{
  as?: "ul" | "ol";
  disabled?: boolean;
  /** Shared SortableJS group name for dragging items from a `palette` into this list. */
  group?: string;
  /** Source-only list: items clone out into a matching `group` target and cannot be reordered here. */
  palette?: boolean;
  /** Allow dragging by the whole entry instead of only `[data-drag-handle]`; mark buttons with `data-drag-ignore`. */
  wholeItem?: boolean;
}>();

const emit = defineEmits<{
  move: [from: number, to: number];
  add: [value: string, to: number];
}>();

const list = useTemplateRef<HTMLElement>("list");
let sortable: Sortable | undefined;
let unmounted = false;

onMounted(async () => {
  const { default: SortableList } = await import("sortablejs");
  if (unmounted || !list.value) return;

  let next: ChildNode | null = null;
  sortable = SortableList.create(list.value, {
    disabled,
    draggable: "[data-sortable]",
    ...(wholeItem || palette
      ? {
          filter: "[data-drag-ignore]",
          preventOnFilter: false,
          // A finger scrolls the page; holding still for a moment picks the entry up.
          delay: 200,
          delayOnTouchOnly: true,
          touchStartThreshold: 5,
        }
      : { handle: "[data-drag-handle]" }),
    ...(group
      ? {
          group: palette
            ? { name: group, pull: "clone", put: false }
            : { name: group, pull: false, put: true },
        }
      : {}),
    sort: !palette,
    animation: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : 180,
    // Browsers disagree about dragging by a button, so Sortable draws the dragged entry itself.
    forceFallback: true,
    fallbackOnBody: true,
    ghostClass: "sortable-placeholder",
    fallbackClass: "sortable-dragged",
    onStart({ item }) {
      next = item.nextSibling;
      // The dragged copy is cloned markup, which has no typed values.
      const fields = item.querySelectorAll("input");
      SortableList.ghost?.querySelectorAll("input").forEach((field, index) => {
        field.value = fields[index]?.value ?? "";
      });
    },
    onAdd({ item, newDraggableIndex, newIndex }) {
      const value = item.dataset["dragValue"];
      // Vue owns the list markup: remove Sortable's cloned DOM node before updating reactive state.
      item.remove();
      if (!value) return;
      emit("add", value, newDraggableIndex ?? newIndex ?? 0);
    },
    onEnd({ item, from, to, oldDraggableIndex, newDraggableIndex }) {
      if (palette || from !== to) return;
      // Put the element back: Vue moves it when the parent changes the order.
      from.insertBefore(item, next);
      if (oldDraggableIndex === undefined || newDraggableIndex === undefined) return;
      if (oldDraggableIndex !== newDraggableIndex) emit("move", oldDraggableIndex, newDraggableIndex);
    },
  });
});

watch(() => disabled, value => sortable?.option("disabled", value));

onBeforeUnmount(() => {
  unmounted = true;
  sortable?.destroy();
});
</script>

<template>
  <component
    :is="as"
    ref="list"
  >
    <slot />
  </component>
</template>
