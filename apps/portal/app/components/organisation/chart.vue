<script lang="ts" setup>
// Nuxt UI has no organisation chart. Dragging has a keyboard alternative: "Reports to" in the form.
import type { Position } from "@athena/contracts";
import { createsCycle } from "@athena/contracts";

const { positions, editable = false, highlighted = null } = defineProps<{
  positions: Position[];
  editable?: boolean;
  highlighted?: Set<string> | null;
}>();

const emit = defineEmits<{
  pick: [id: string];
  move: [id: string, parentId: string | null];
}>();

const { t } = useI18n();

const MIN_ZOOM = 0.4;
const roots = computed(() => positionTree(positions));
const dragging = ref<string | null>(null);
const overTop = ref<boolean>(false);
const zoom = ref<number>(1);

const viewport = useTemplateRef<HTMLElement>("viewport");
const chart = useTemplateRef<HTMLElement>("chart");

const blocked = computed<Set<string>>(() => {
  const id = dragging.value;
  if (!id) return new Set();
  const current = positions.find(item => item.id === id)?.parent_id;
  // Its present manager changes nothing, so it is no target either.
  return new Set(positions
    .filter(item => item.id === current || createsCycle(positions, id, item.id))
    .map(item => item.id));
});

function drop(parentId: string | null) {
  overTop.value = false;
  if (dragging.value) emit("move", dragging.value, parentId);
  dragging.value = null;
}

function setZoom(value: number) {
  zoom.value = Math.min(1.2, Math.max(MIN_ZOOM, Math.round(value * 10) / 10));
}
function fit() {
  if (!viewport.value || !chart.value) return;
  // `zoom` changes layout, so the natural width is the measured one divided by it.
  const natural = chart.value.scrollWidth / zoom.value;
  zoom.value = Math.min(1, Math.max(MIN_ZOOM, viewport.value.clientWidth / natural));
}

const { isMobile } = useScreen();
onMounted(() => {
  if (isMobile.value) void nextTick(fit);
});
</script>

<template>
  <div class="space-y-3">
    <div class="flex items-center justify-end gap-1 print:hidden">
      <UButton
        icon="i-lucide-zoom-out"
        color="neutral"
        variant="ghost"
        size="sm"
        :aria-label="t('organisation.zoomOut')"
        :disabled="zoom <= MIN_ZOOM"
        @click="setZoom(zoom - 0.1)"
      />

      <span class="w-12 text-center text-xs text-muted tabular-nums">{{ Math.round(zoom * 100) }}%</span>

      <UButton
        icon="i-lucide-zoom-in"
        color="neutral"
        variant="ghost"
        size="sm"
        :aria-label="t('organisation.zoomIn')"
        :disabled="zoom >= 1.2"
        @click="setZoom(zoom + 0.1)"
      />

      <UButton
        :label="t('organisation.fit')"
        color="neutral"
        variant="ghost"
        size="sm"
        @click="fit"
      />
    </div>

    <div
      v-if="editable && dragging"
      class="rounded-lg border border-dashed py-3 text-center text-sm"
      :class="overTop ? 'border-primary text-primary' : 'border-accented text-muted'"
      @dragover.prevent="overTop = true"
      @dragleave="overTop = false"
      @drop.prevent="drop(null)"
    >
      {{ t("organisation.dropTop") }}
    </div>

    <div
      ref="viewport"
      class="overflow-x-auto rounded-lg border border-default bg-muted py-6"
    >
      <ul
        ref="chart"
        class="mx-auto flex w-max gap-6 px-4"
        :style="{ zoom }"
      >
        <OrganisationChartNode
          v-for="root in roots"
          :key="root.position.id"
          :node="root"
          :editable="editable"
          :dragging="dragging"
          :blocked="blocked"
          :highlighted="highlighted"
          @pick="emit('pick', $event)"
          @drag="dragging = $event"
          @drop="drop"
        />
      </ul>
    </div>
  </div>
</template>
