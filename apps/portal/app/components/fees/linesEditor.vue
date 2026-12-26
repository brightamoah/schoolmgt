<script lang="ts" setup>
import type { FeeAudience, FeeCategory } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import type { FeeLineDraft } from "~/utils/feeLines";
import { feeAudienceSchema, feeCategorySchema } from "@athena/contracts";

const { currency, audience = false } = defineProps<{
  currency: string;
  /** Lets a line apply only to day or boarding learners. */
  audience?: boolean;
}>();

const lines = defineModel<FeeLineDraft[]>({ required: true });

const { t } = useI18n();
const money = useMoney(() => currency);

const categoryItems = computed<SelectMenuItem[]>(() =>
  feeCategorySchema.options.map(value => ({
    label: t(`fees.categories.${value}`),
    value,
  })));
const audienceItems = computed<SelectMenuItem[]>(() =>
  feeAudienceSchema.options.map(value => ({
    label: t(`fees.audiences.${value}`),
    value,
  })));

const totals = computed<{ key: string; label: string; amount: number }[]>(() => {
  const sum = (kinds: FeeAudience[]) =>
    lines.value.filter(line => kinds.includes(line.audience)).reduce((total, line) => total + (line.amount ?? 0), 0);
  return audience && lines.value.some(line => line.audience !== "all")
    ? [
        {
          key: "day",
          label: t("fees.audiences.day"),
          amount: sum(["all", "day"]),
        },
        {
          key: "boarding",
          label: t("fees.audiences.boarding"),
          amount: sum(["all", "boarding"]),
        },
      ]
    : [
        {
          key: "all",
          label: t("fees.total"),
          amount: sum(["all", "day", "boarding"]),
        },
      ];
});

function setCategory(line: FeeLineDraft, category: FeeCategory) {
  // Follow the category until someone types their own description.
  if (!line.description || line.description === t(`fees.categories.${line.category}`)) {
    line.description = t(`fees.categories.${category}`);
  }
  line.category = category;
}

function move(from: number, to: number) {
  lines.value = moveItem(lines.value, from, to);
}

function add() {
  lines.value.push({
    ...newFeeLine(),
    description: t("fees.categories.other"),
    category: "other",
  });
}
</script>

<template>
  <div class="space-y-3">
    <FormSortableList
      class="space-y-3"
      @move="move"
    >
      <li
        v-for="(line, index) in lines"
        :key="line.key"
        data-sortable
        class="grid items-center gap-2 border-b border-default pb-3 sm:border-0 sm:pb-0"
        :class="audience
          ? 'sm:grid-cols-[2rem_9.5rem_minmax(0,1fr)_8.5rem_8.5rem_auto]'
          : 'sm:grid-cols-[2rem_10rem_minmax(0,1fr)_9rem_auto]'"
      >
        <FormDragHandle
          :index="index"
          :count="lines.length"
          class="justify-self-start"
          @move="move"
        />

        <USelectMenu
          :model-value="line.category"
          :items="categoryItems"
          value-key="value"
          :aria-label="t('fees.lines.category')"
          class="w-full"
          @update:model-value="setCategory(line, $event as FeeCategory)"
        />

        <UInput
          v-model="line.description"
          :maxlength="120"
          :aria-label="t('fees.lines.description')"
          :placeholder="t('fees.lines.description')"
          class="w-full"
        />

        <USelectMenu
          v-if="audience"
          v-model="line.audience"
          :items="audienceItems"
          value-key="value"
          :aria-label="t('fees.lines.audience')"
          class="w-full"
        />

        <FormMoneyInput
          v-model="line.amount"
          :currency="currency"
          :aria-label="t('fees.amount')"
          class="w-full"
        />

        <UButton
          icon="i-lucide-trash-2"
          color="error"
          variant="ghost"
          size="sm"
          :disabled="lines.length === 1"
          :aria-label="t('common.delete')"
          class="justify-self-end"
          @click="lines.splice(index, 1)"
        />
      </li>
    </FormSortableList>

    <div class="flex flex-wrap justify-between items-center gap-3">
      <UButton
        :label="t('fees.lines.add')"
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
        size="sm"
        :disabled="lines.length >= 40"
        @click="add"
      />

      <dl class="flex flex-wrap gap-x-6 text-sm">
        <div
          v-for="total in totals"
          :key="total.key"
          class="flex gap-2"
        >
          <dt class="text-muted">
            {{ total.label }}
          </dt>

          <dd class="font-semibold tabular-nums text-highlighted">
            {{ money(total.amount) }}
          </dd>
        </div>
      </dl>
    </div>
  </div>
</template>
