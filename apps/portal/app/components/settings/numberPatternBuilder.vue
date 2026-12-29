<script lang="ts" setup>
import type { Institution, NumberKind, NumberToken } from "@athena/contracts";
import type { DropdownMenuItem } from "@nuxt/ui";
import {
  formatDocumentNumber,
  insertNumberPatternToken,
  MAX_NUMBER_PATTERN,
  moveNumberPatternPart,
  NUMBER_TOKENS,
  parseNumberPatternParts,
  removeNumberPatternPart,
} from "@athena/contracts";

/**
 * Interactive number format editor: direct pattern input + common presets + draggable active parts
 * (reordering updates the format string immediately) + clickable/draggable token palette.
 */
const { institution, kind, digits, nextNumber, disabled = false } = defineProps<{
  institution: Institution;
  kind: NumberKind;
  digits: number;
  nextNumber: number;
  disabled?: boolean;
}>();

const pattern = defineModel<string>({ required: true });

const { t } = useI18n();
const dragGroup = `number-pattern-${kind}-${useId()}`;

/** Common formats to start from; any other can be typed or built by dragging parts. */
const suggestions: Record<NumberKind, string[]> = {
  admission: [
    "{CODE}/{YEAR}/{NUMBER}",
    "ADM/{CODE}/{YEAR}/{NUMBER}",
    "{YEAR}/{CODE}/{NUMBER}",
    "ADM-{NUMBER}",
  ],
  application: [
    "APP/{CODE}/{YEAR}/{NUMBER}",
    "APP-{YEAR}-{NUMBER}",
    "{CODE}/APP/{YY}/{NUMBER}",
    "APP{NUMBER}",
  ],
  staff: [
    "STF/{CODE}/{YEAR}/{NUMBER}",
    "{CODE}/STF/{NUMBER}",
    "STF-{YEAR}-{NUMBER}",
    "STF{NUMBER}",
  ],
  invoice: [
    "INV/{CODE}/{YEAR}/{NUMBER}",
    "INV-{YEAR}-{NUMBER}",
    "{CODE}/{YY}/{NUMBER}",
    "INV{NUMBER}",
  ],
  receipt: [
    "RCT/{CODE}/{YEAR}/{NUMBER}",
    "RCT-{YEAR}-{NUMBER}",
    "{CODE}/R/{YY}/{NUMBER}",
    "RCT{NUMBER}",
  ],
};

const formatItems = computed<DropdownMenuItem[]>(() =>
  suggestions[kind].map(candidate => ({
    label: formatDocumentNumber({ pattern: candidate, digits }, {
      code: institution.code,
      date: todayIsoDate(),
      sequence: nextNumber || 1,
    }),
    onSelect: () => {
      pattern.value = candidate;
    },
  })));

const parsed = computed(() => parseNumberPatternParts(pattern.value));

const tokens = computed(() =>
  NUMBER_TOKENS.map(token => ({
    token,
    label: t(`settings.numbering.tokens.${token.slice(1, -1)}`),
    used: pattern.value.includes(token),
  })));

function partLabel(part: ReturnType<typeof parseNumberPatternParts>["parts"][number]): string {
  return part.kind === "token"
    ? t(`settings.numbering.tokens.${part.value.slice(1, -1)}`)
    : part.value;
}

function movePart(from: number, to: number) {
  pattern.value = moveNumberPatternPart(pattern.value, from, to);
}

function addPart(token: NumberToken, index?: number) {
  pattern.value = insertNumberPatternToken(pattern.value, token, index);
}

function addDraggedPart(value: string, index: number) {
  if (!NUMBER_TOKENS.includes(value as NumberToken)) return;
  addPart(value as NumberToken, index);
}

function removePart(index: number) {
  pattern.value = removeNumberPatternPart(pattern.value, index);
}
</script>

<template>
  <div class="space-y-2.5">
    <UFieldGroup class="w-full">
      <UInput
        v-model="pattern"
        :maxlength="MAX_NUMBER_PATTERN"
        :placeholder="t('placeholders.numberFormat')"
        :disabled="disabled"
        autocomplete="off"
        class="min-w-0 flex-1"
      />

      <UDropdownMenu
        :items="formatItems"
        :content="{ align: 'end' }"
      >
        <UButton
          :aria-label="t('settings.numbering.common')"
          color="neutral"
          variant="outline"
          icon="i-lucide-chevron-down"
          :disabled="disabled"
        />
      </UDropdownMenu>
    </UFieldGroup>

    <div class="space-y-1.5">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs text-muted">
          {{ t("settings.numbering.dragHint") }}
        </span>
      </div>

      <FormSortableList
        :group="dragGroup"
        :disabled="disabled"
        whole-item
        class="flex min-h-10 flex-wrap items-center gap-1.5 rounded-md border border-dashed border-default bg-muted/30 p-1.5"
        @move="movePart"
        @add="addDraggedPart"
      >
        <li
          v-for="(part, index) in parsed.parts"
          :key="part.id"
          data-sortable
          class="inline-flex select-none items-center gap-0.5 rounded-md border border-default bg-default py-0.5 ps-0.5 pe-1 text-xs font-medium shadow-xs"
          :class="[
            disabled ? '' : 'cursor-grab active:cursor-grabbing',
            part.kind === 'token' && part.value === '{NUMBER}' ? 'border-primary/40 text-primary' : 'text-highlighted',
          ]"
        >
          <FormDragHandle
            :index="index"
            :count="parsed.parts.length"
            :disabled="disabled"
            axis="horizontal"
            size="xs"
          />

          <span class="px-0.5">{{ partLabel(part) }}</span>

          <UButton
            v-if="!(part.kind === 'token' && part.value === '{NUMBER}')"
            data-drag-ignore
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            size="xs"
            square
            :disabled="disabled"
            :aria-label="t('common.remove')"
            @click="removePart(index)"
          />
        </li>
      </FormSortableList>
    </div>

    <FormSortableList
      :group="dragGroup"
      :disabled="disabled"
      palette
      whole-item
      class="flex flex-wrap gap-1.5"
    >
      <li
        v-for="item in tokens"
        :key="item.token"
        :data-sortable="item.used || disabled ? undefined : ''"
        :data-drag-value="item.token"
      >
        <UButton
          :label="item.label"
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
          size="xs"
          :disabled="item.used || disabled"
          :class="item.used || disabled ? '' : 'cursor-grab active:cursor-grabbing'"
          @click="addPart(item.token)"
        />
      </li>
    </FormSortableList>
  </div>
</template>
