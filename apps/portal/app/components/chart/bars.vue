<script lang="ts" setup>
import type { ChartPoint } from "@tanstack/charts/vue";
import { barY, colorLegend, colorLegendItems, defineChart, group, ruleY } from "@tanstack/charts";
import { scaleBand } from "@tanstack/charts/scales/band";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { scaleOrdinal } from "@tanstack/charts/scales/ordinal";

export interface ChartBarSeries {
  key: string;
  label: string;
  color: "primary" | "success" | "warning" | "error" | "info";
}

const { data, index, categories, stacked = false, format, height, label } = defineProps<{
  data: Record<string, string | number>[];
  /** The key with the name of each bar. */
  index: string;
  categories: ChartBarSeries[];
  stacked?: boolean;
  /** Writes a value beside the chart and in the tooltip. */
  format?: (value: number) => string;
  height: number;
  /** For screen readers. */
  label: string;
}>();

const emit = defineEmits<{
  /** `index` is the place in `data`, and `series` the key of the category. */
  select: [bar: { index: number; series: string; value: number }];
}>();

interface Bar {
  x: string;
  index: number;
  category: string;
  series: string;
  value: number;
}

const { locale } = useI18n();
const write = (value: number) => format?.(value) ?? new Intl.NumberFormat(locale.value).format(value);

const names = computed<string[]>(() => distinctChartNames(data.map(row => String(row[index] ?? ""))));
const bars = computed<Bar[]>(() => data.flatMap((row, position) => categories.map(series => ({
  x: names.value[position]!,
  index: position,
  category: series.label,
  series: series.key,
  value: Number(row[series.key] ?? 0),
}))));

function onSelect(point: ChartPoint<any> | null) {
  if (!point) return;
  const bar = point.datum as Bar;
  emit("select", { index: bar.index, series: bar.series, value: bar.value });
}

const definition = computed(() => {
  const rows = bars.value;
  const labels = names.value;
  const series = categories.map(item => item.label);
  return defineChart(({ width }) => {
    const plan = planChartLabels(labels, width);
    const fontSize = width < 360
      ? 10
      : 11;
    // Text turns around its baseline; this puts its middle under the bar.
    const dx = Math.sin(-plan.rotate * Math.PI / 180) * fontSize * 0.35;
    const channels = {
      x: "x",
      y: "value",
      z: "category",
      color: "category",
    } as const;
    return {
      marks: [
        stacked
          ? barY(rows, {
              ...channels,
              inset: 1,
              radius: { end: 4, stack: "outer" },
            })
          : barY(rows, {
              ...channels,
              inset: 1,
              radius: { end: 4 },
              layout: group({ padding: 0.1 }),
            }),
        ruleY([0]),
      ],
      scales: {
        x: {
          scale: () => scaleBand<string>().padding(0.2),
          axis: {
            ticks: {
              values: labels.filter((_, position) => position % plan.every === 0),
              format: shortChartLabel,
            },
            tickLabels: plan.rotate === 0
              ? { thin: false, fontSize }
              : {
                  thin: false,
                  fontSize,
                  rotate: plan.rotate,
                  dx,
                  dy: -fontSize * 0.4,
                },
          },
        },
        y: {
          scale: scaleLinear,
          nice: true,
          grid: true,
          axis: {
            ticks: { format: write },
          },
        },
      },
      color: {
        scale: scaleOrdinal<string, string>()
          .domain(series)
          .range(series.map((_, position) => `var(--ts-chart-${position + 1})`)),
        legend: series.length > 1
          ? colorLegend({
              items: colorLegendItems({ justify: "center", gap: 16 }),
            })
          : undefined,
      },
    };
  }, {
    svgAnimation: true,
    focus: "group-x",
    maxFocusDistance: Number.POSITIVE_INFINITY,
  });
});

function tooltipRows(points: readonly ChartPoint<any>[], active: ChartPoint<any>) {
  return categories.flatMap((series) => {
    const point = points.find(item => (item.datum as Bar).category === series.label);
    return point
      ? [
          {
            label: series.label,
            value: write((point.datum as Bar).value),
            color: point.color,
            active: points.length > 1 && point === active,
          },
        ]
      : [];
  });
}
</script>

<template>
  <UChart
    type="bar"
    :definition="definition"
    :categories="categories"
    :height="height"
    :aria-label="label"
    @select="onSelect"
  >
    <template #tooltip="{ points, primaryPoint }">
      <p class="font-medium text-highlighted">
        {{ (primaryPoint.datum as Bar).x }}
      </p>

      <div
        v-for="row in tooltipRows(points, primaryPoint)"
        :key="row.label"
        class="flex items-center gap-1.5"
        :class="row.active ? 'text-highlighted' : 'text-muted'"
      >
        <span
          class="rounded-full size-2 shrink-0"
          :style="{ backgroundColor: row.color }"
        />

        <span class="truncate">{{ row.label }}</span>

        <span class="ms-auto ps-4 font-medium tabular-nums text-highlighted">{{ row.value }}</span>
      </div>
    </template>
  </UChart>
</template>
