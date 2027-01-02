<script lang="ts" setup>
// Nuxt UI has no field for a length of time; this joins a number with its unit, in school days.
import type { SelectMenuItem } from "@nuxt/ui";
import { addDays, breakLength, SCHOOL_WEEK } from "@athena/contracts";

const { before, after, name, disabled = false } = defineProps<{
  /** The day the term before the break ends. */
  before: string;
  /** The day school starts again. */
  after: string;
  /** What comes after the break, for screen readers. */
  name: string;
  label: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  /** The new length, in school days. */
  change: [schoolDays: number];
}>();

type Unit = "days" | "weeks";

const { t, locale } = useI18n();

const days = computed<number>(() => breakLength({ ends_on: before }, { starts_on: after }));
const wholeWeeks = computed<boolean>(() => days.value % SCHOOL_WEEK === 0);

const chosenUnit = ref<Unit>("weeks");
/** Breaks that are not whole weeks can only be told in days. */
const unit = computed<Unit>(() => (wholeWeeks.value
  ? chosenUnit.value
  : "days"));
const amount = computed<number>(() => (unit.value === "weeks"
  ? days.value / SCHOOL_WEEK
  : days.value));

const unitItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("academics.breaks.weeks", amount.value),
    value: "weeks",
  },
  {
    label: t("academics.breaks.days", amount.value),
    value: "days",
  },
]);

const dates = computed<string>(() => (addDays(before, 1) < after
  ? t("academics.years.dates", {
      start: formatDay(addDays(before, 1), locale.value),
      end: formatDay(addDays(after, -1), locale.value),
    })
  : t("academics.periods.noBreak")));

function changeAmount(value: number | null | undefined) {
  if (typeof value !== "number") return;
  const next = Math.round(value) * (unit.value === "weeks"
    ? SCHOOL_WEEK
    : 1);
  // Counting in days must not jump to weeks when it passes a multiple of five.
  chosenUnit.value = unit.value;
  if (next !== days.value) emit("change", next);
}

function changeUnit(value: Unit) {
  chosenUnit.value = value;
  if (value === "weeks" && !wholeWeeks.value) {
    emit("change", Math.max(1, Math.round(days.value / SCHOOL_WEEK)) * SCHOOL_WEEK);
  }
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
    <span class="flex items-center gap-2 text-sm text-toned sm:w-36">
      <UIcon
        :name="days > 0 ? 'i-lucide-luggage' : 'i-lucide-triangle-alert'"
        class="size-4 shrink-0"
        :class="days > 0 ? 'text-primary' : 'text-warning'"
      />
      {{ label }}
    </span>

    <div class="flex items-center gap-2">
      <UInputNumber
        :model-value="amount"
        :min="0"
        :max="unit === 'weeks' ? 26 : 130"
        :disabled="disabled"
        :aria-label="t('academics.breaks.amount', { name })"
        class="w-28"
        @update:model-value="changeAmount"
      />

      <USelectMenu
        :model-value="unit"
        :items="unitItems"
        value-key="value"
        :search-input="false"
        :disabled="disabled"
        :aria-label="t('academics.breaks.unit', { name })"
        class="w-36"
        @update:model-value="(value: string) => changeUnit(value as Unit)"
      />
    </div>

    <span class="text-sm text-muted tabular-nums">{{ dates }}</span>
  </div>
</template>
