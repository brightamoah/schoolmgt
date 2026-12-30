<script lang="ts" setup>
// How a whole is divided, as a donut or a pie. UChart draws the ring; Nuxt UI has no legend with values and
// shares that can also be opened from the keyboard.
export interface ShareItem {
  key: string;
  label: string;
  value: number;
  /** A theme colour when it means something, such as `success`; otherwise the next chart colour. */
  color?: "primary" | "success" | "warning" | "error" | "info" | "neutral";
}

const { items, variant = "donut", format, total = "", totalLabel = "", height = 210, selectable = false, label } = defineProps<{
  items: ShareItem[];
  variant?: "donut" | "pie";
  /** Writes a value in the legend and the tooltip. */
  format: (value: number) => string;
  /** In the middle of a donut. A pie has no room for it. */
  total?: string;
  totalLabel?: string;
  height?: number;
  /** Slices and legend rows can be opened. */
  selectable?: boolean;
  /** For screen readers. */
  label: string;
}>();

const emit = defineEmits<{ select: [key: string] }>();
const { t, locale } = useI18n();

/** Wide enough to read as a ring, with room for the total. More than the radius fills the whole circle. */
const RING = 38;
const FILLED = 1000;

const sum = computed<number>(() => items.reduce((all, item) => all + item.value, 0));
const percent = computed(() => new Intl.NumberFormat(locale.value, { style: "percent", maximumFractionDigits: 1 }));
const rows = computed(() => items.map((item, index) => ({
  ...item,
  fill: item.color
    ? `var(--ui-${item.color === "neutral"
      ? "bg-inverted"
      : item.color})`
    : `var(--ui-chart-${(index % 6) + 1})`,
  share: percent.value.format(sum.value > 0
    ? item.value / sum.value
    : 0),
})));

function onSelect(point: { datum: unknown } | null) {
  if (!selectable || !point) return;
  const name = (point.datum as { label?: unknown }).label;
  const item = items.find(row => row.label === name);
  if (item) emit("select", item.key);
}
</script>

<template>
  <div class="flex min-w-0 flex-1 flex-col gap-4">
    <ChartFill
      v-slot="{ height: free }"
      :min="height"
    >
      <UChart
        type="donut"
        :data="rows"
        index="label"
        :categories="[{ key: 'value', label }]"
        :colors="rows.map(row => row.fill)"
        :format="format"
        :height="free"
        :thickness="variant === 'pie' ? FILLED : RING"
        :legend="false"
        :aria-label="label"
        :class="[
          selectable ? 'cursor-pointer' : '',
          rows.length > 1 ? '[&_path]:stroke-(--ui-bg) [&_path]:stroke-2' : '',
        ]"
        @select="onSelect"
      >
        <template
          v-if="variant === 'donut' && total"
          #center
        >
          <span class="max-w-28 text-center text-lg font-semibold leading-tight tabular-nums text-highlighted">{{ total }}</span>

          <span class="max-w-28 text-center text-xs text-muted">{{ totalLabel }}</span>
        </template>
      </UChart>
    </ChartFill>

    <ul class="space-y-0.5 text-sm">
      <li
        v-for="row in rows"
        :key="row.key"
      >
        <component
          :is="selectable ? 'button' : 'div'"
          :type="selectable ? 'button' : undefined"
          :aria-label="selectable ? t('charts.open', { name: row.label }) : undefined"
          class="flex min-h-9 w-full items-center gap-2.5 rounded-md px-2 text-start"
          :class="selectable ? 'cursor-pointer hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary' : ''"
          @click="selectable && emit('select', row.key)"
        >
          <span
            class="size-3 shrink-0 rounded-xs"
            :style="{ backgroundColor: row.fill }"
            aria-hidden="true"
          />

          <span class="min-w-0 flex-1 truncate text-default">{{ row.label }}</span>

          <span class="font-medium tabular-nums text-highlighted">{{ format(row.value) }}</span>

          <span class="w-14 text-end tabular-nums text-muted">{{ row.share }}</span>
        </component>
      </li>
    </ul>
  </div>
</template>
