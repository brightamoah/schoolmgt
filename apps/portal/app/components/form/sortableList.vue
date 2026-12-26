<script lang="ts" setup>
/**
 * Drag and drop for a list whose order is saved (Nuxt UI has no sortable list). Entries carry
 * `data-sortable` and contain a `<FormDragHandle>`. The parent changes the order on `move`.
 *
 * Mark a heading inside an entry with `data-drag-hide` to leave it behind while dragging.
 * Do not add `v-auto-animate` to it: Sortable animates the entries itself.
 */
import type Sortable from "sortablejs";

const { as = "ul", disabled = false } = defineProps<{
  as?: "ul" | "ol";
  disabled?: boolean;
}>();

const emit = defineEmits<{ move: [from: number, to: number] }>();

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
    handle: "[data-drag-handle]",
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
    onEnd({ item, from, oldDraggableIndex, newDraggableIndex }) {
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
