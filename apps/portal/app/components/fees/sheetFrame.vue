<script lang="ts" setup>
import type { DocumentPaperSize } from "~/utils/invoiceDesign";

/** Shows paper at its real proportions, shrunk to the space there is. Printing ignores the shrinking. */
const { paper } = defineProps<{ paper: DocumentPaperSize }>();

const frame = useTemplateRef<HTMLElement>("frame");
const available = ref<number>(0);
let observer: ResizeObserver | null = null;

const width = computed<number>(() => PAPER[paper].width);
const zoom = computed<number>(() =>
  available.value > 0
    ? Math.min(1, available.value / width.value)
    : 1);

onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    available.value = entry?.contentRect.width ?? 0;
  });
  if (frame.value) observer.observe(frame.value);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <div
    ref="frame"
    class="w-full overflow-hidden print:overflow-visible"
  >
    <div
      class="sheet-frame mx-auto space-y-6"
      :style="{ width: `${width}px`, zoom }"
    >
      <slot />
    </div>
  </div>
</template>
