<script lang="ts" setup>
import type { ReportCardSubject } from "@athena/contracts";

/**
 * Print-safe vector SVG grouped bar chart comparing each subject's learner score,
 * class average and class highest ("topper") on a 0–100 scale.
 */
const {
  subjects,
  learnerLabel,
  primaryColor,
  secondaryColor,
  topperColor = "#1e293b",
} = defineProps<{
  subjects: readonly ReportCardSubject[];
  learnerLabel: string;
  primaryColor: string;
  secondaryColor: string;
  topperColor?: string;
}>();

const { t } = useI18n();

const chartSubjects = computed(() =>
  subjects.filter(item => item.total !== null || item.class_average !== null || item.highest !== null),
);

const hasAverage = computed<boolean>(() => chartSubjects.value.some(item => item.class_average !== null));
const hasTopper = computed<boolean>(() => chartSubjects.value.some(item => item.highest !== null));

const WIDTH = 760;
const HEIGHT = 235;
const PAD_LEFT = 40;
const PAD_RIGHT = 14;
const PAD_TOP = 20;
const PAD_BOTTOM = 50;
const PLOT_W = WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_H = HEIGHT - PAD_TOP - PAD_BOTTOM;
const TICKS = [0, 25, 50, 75, 100] as const;

function yFor(score: number): number {
  const clamped = Math.max(0, Math.min(100, score));
  return PAD_TOP + PLOT_H - (clamped / 100) * PLOT_H;
}

function wrapLabel(name: string, maxChars: number): string[] {
  const words = name.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    }
    else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    }
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

type Bar = {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
  value: number;
  fill: string;
};

type Group = {
  id: string;
  centerX: number;
  lines: string[];
  bars: Bar[];
};

const groups = computed<Group[]>(() => {
  const list = chartSubjects.value;
  if (list.length === 0) return [];
  const slotW = PLOT_W / list.length;
  const seriesCount = 1 + (hasAverage.value ? 1 : 0) + (hasTopper.value ? 1 : 0);
  const innerW = Math.min(slotW * 0.78, seriesCount * 22 + (seriesCount - 1) * 3);
  const gap = 3;
  const barW = Math.max(6, (innerW - gap * (seriesCount - 1)) / seriesCount);
  const maxChars = Math.max(8, Math.floor(slotW / 6.2));

  return list.map((subject, index) => {
    const centerX = PAD_LEFT + slotW * (index + 0.5);
    const startX = centerX - innerW / 2;
    const entries: { key: string; value: number | null; fill: string }[] = [
      { key: "learner", value: subject.total, fill: primaryColor },
      ...(hasAverage.value
        ? [
            { key: "avg", value: subject.class_average, fill: secondaryColor },
          ]
        : []),
      ...(hasTopper.value
        ? [
            { key: "top", value: subject.highest, fill: topperColor },
          ]
        : []),
    ];

    const bars: Bar[] = entries.flatMap((entry, barIndex) => {
      if (entry.value === null) return [];
      const y = yFor(entry.value);
      return [
        {
          key: entry.key,
          x: startX + barIndex * (barW + gap),
          y,
          width: barW,
          height: Math.max(1, PAD_TOP + PLOT_H - y),
          value: Math.round(entry.value),
          fill: entry.fill,
        },
      ];
    });

    return {
      id: subject.course_id,
      centerX,
      lines: wrapLabel(subject.name, maxChars),
      bars,
    };
  });
});
</script>

<template>
  <div
    v-if="groups.length > 0"
    class="rounded-lg border border-default bg-default p-3.5"
  >
    <div class="mb-2 space-y-0.5">
      <h3 class="text-[11px] font-bold uppercase tracking-wider text-highlighted">
        {{ t("assessment.report.chart.title") }}
      </h3>

      <p class="text-[10px] text-muted">
        {{ t("assessment.report.chart.subtitle") }}
      </p>
    </div>

    <svg
      :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
      class="block h-auto w-full"
      role="img"
      :aria-label="t('assessment.report.chart.title')"
    >
      <!-- Horizontal gridlines & Y-axis ticks -->
      <g
        v-for="tick in TICKS"
        :key="tick"
      >
        <line
          :x1="PAD_LEFT"
          :x2="WIDTH - PAD_RIGHT"
          :y1="yFor(tick)"
          :y2="yFor(tick)"
          stroke="currentColor"
          class="text-default"
          :stroke-opacity="tick === 0 ? 0.3 : 0.12"
          :stroke-dasharray="tick === 0 ? undefined : '2 2'"
          stroke-width="1"
        />

        <text
          :x="PAD_LEFT - 6"
          :y="yFor(tick) + 3"
          text-anchor="end"
          fill="currentColor"
          class="text-muted"
          font-size="9"
        >
          {{ tick }}
        </text>
      </g>

      <!-- Subject bar groups -->
      <g
        v-for="group in groups"
        :key="group.id"
      >
        <g
          v-for="bar in group.bars"
          :key="bar.key"
        >
          <rect
            :x="bar.x"
            :y="bar.y"
            :width="bar.width"
            :height="bar.height"
            :fill="bar.fill"
            rx="1.5"
          />

          <text
            :x="bar.x + bar.width / 2"
            :y="bar.y - 3.5"
            text-anchor="middle"
            fill="currentColor"
            class="text-highlighted"
            font-size="8.5"
            font-weight="600"
          >
            {{ bar.value }}
          </text>
        </g>

        <text
          :x="group.centerX"
          :y="PAD_TOP + PLOT_H + 13"
          text-anchor="middle"
          fill="currentColor"
          class="text-default"
          font-size="8.5"
        >
          <tspan
            v-for="(line, lineIdx) in group.lines"
            :key="lineIdx"
            :x="group.centerX"
            :dy="lineIdx === 0 ? 0 : 10"
          >
            {{ line }}
          </tspan>
        </text>
      </g>
    </svg>

    <!-- Legend -->
    <div class="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[10px] text-muted">
      <span class="inline-flex items-center gap-1.5">
        <span
          class="inline-block size-2.5 rounded-xs"
          :style="{ backgroundColor: primaryColor }"
        />

        <span>{{ learnerLabel }}</span>
      </span>

      <span
        v-if="hasAverage"
        class="inline-flex items-center gap-1.5"
      >
        <span
          class="inline-block size-2.5 rounded-xs"
          :style="{ backgroundColor: secondaryColor }"
        />

        <span>{{ t("assessment.report.classAverage") }}</span>
      </span>

      <span
        v-if="hasTopper"
        class="inline-flex items-center gap-1.5"
      >
        <span
          class="inline-block size-2.5 rounded-xs"
          :style="{ backgroundColor: topperColor }"
        />

        <span>{{ t("assessment.report.chart.topper") }}</span>
      </span>
    </div>
  </div>
</template>
