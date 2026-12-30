<script lang="ts" setup>
// UChart needs its height in pixels. This gives a chart whatever its card has left, so a card beside a taller one has
// no empty space below its chart. The card is a flex column.
const { min = 220 } = defineProps<{ min?: number }>();

const box = useTemplateRef<HTMLElement>("box");
const height = ref<number>(0);
const shown = computed<number>(() => Math.max(min, Math.floor(height.value)));
let observer: ResizeObserver | null = null;

onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    height.value = entry?.contentRect.height ?? 0;
  });
  if (box.value) observer.observe(box.value);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <div
    ref="box"
    class="relative min-w-0 flex-1"
    :style="{ minHeight: `${min}px` }"
  >
    <!-- Taken out of the flow: otherwise the chart would keep the card from becoming smaller again. -->
    <div class="absolute inset-0">
      <slot :height="shown" />
    </div>
  </div>
</template>
