<script lang="ts" setup>
import type { GradeBand } from "@athena/contracts";

// Draws a grading scheme on a 0–100 ruler: each grade is as wide as its score range, with the pass
// mark on the line. Nuxt UI has no segmented scale. The bands table carries the same facts in words.
const { bands } = defineProps<{
  bands: GradeBand[];
}>();

const { t, locale } = useI18n();

type Segment = { key: string; grade: string; start: number; width: number; pass: boolean };

/** A band runs up to where the next one starts, so 70–79 and 80–100 meet without a gap. */
const segments = computed<Segment[]>(() => {
  const sorted = [...bands].sort((a, b) => a.min_score - b.min_score);
  return sorted.map((band, index) => {
    const end = Math.min(100, sorted[index + 1]?.min_score ?? 100);
    return {
      key: `${index}-${band.grade}`,
      grade: band.grade,
      start: band.min_score,
      width: Math.max(0, end - band.min_score),
      pass: band.is_pass,
    };
  });
});
const passMark = computed<number | null>(() => gradePassMark(bands));
</script>

<template>
  <div
    class="space-y-1.5"
    role="img"
    :aria-label="passMark === null
      ? t('assessment.settings.schemes.noPass')
      : t('assessment.settings.schemes.passFrom', { score: formatScore(passMark, locale, 2) })"
  >
    <div class="flex h-10 w-full gap-0.5 overflow-hidden rounded-md">
      <div
        v-for="segment in segments"
        :key="segment.key"
        class="flex min-w-0 items-center justify-center overflow-hidden text-xs font-semibold text-inverted"
        :class="segment.pass ? 'bg-grade-pass' : 'bg-grade-fail'"
        :style="{ width: `${segment.width}%` }"
      >
        <span
          v-if="segment.width >= 4"
          class="whitespace-nowrap"
        >{{ segment.grade }}</span>
      </div>
    </div>

    <div class="relative h-4 text-xs text-muted tabular-nums">
      <span class="absolute start-0">0</span>

      <span
        v-if="passMark !== null && passMark > 8 && passMark < 92"
        class="absolute -translate-x-1/2 font-semibold whitespace-nowrap text-highlighted"
        :style="{ left: `${passMark}%` }"
      >{{ formatScore(passMark, locale, 2) }}</span>

      <span class="absolute end-0">100</span>
    </div>
  </div>
</template>
