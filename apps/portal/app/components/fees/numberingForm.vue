<script lang="ts" setup>
import type { Institution, Numbering, NumberKind, NumberPatternProblem, NumberReset } from "@athena/contracts";
import type { DropdownMenuItem, SelectMenuItem } from "@nuxt/ui";
import {
  formatDocumentNumber,
  MAX_NEXT_NUMBER,
  MAX_NUMBER_PATTERN,
  NUMBER_TOKENS,
  numberKindSchema,
  numberPatternProblem,
  numberResetSchema,
} from "@athena/contracts";

const { institution, numbering } = defineProps<{
  institution: Institution;
  numbering: Numbering;
}>();
const emit = defineEmits<{ saved: [numbering: Numbering] }>();

const { t } = useI18n();
const confirm = useConfirm();
const { run, pending } = useApiAction();

const kinds = numberKindSchema.options;
const state = reactive<Numbering>({
  invoice: { ...numbering.invoice },
  receipt: { ...numbering.receipt },
});
watch(() => numbering, (value) => {
  for (const kind of kinds) Object.assign(state[kind], value[kind]);
});
const changed = computed<boolean>(() => JSON.stringify(state) !== JSON.stringify({
  invoice: {
    ...state.invoice,
    ...numbering.invoice,
  },
  receipt: {
    ...state.receipt,
    ...numbering.receipt,
  },
}));
useUnsavedChanges(() => changed.value);

/** Common formats to start from; any other can be typed. */
const suggestions: Record<NumberKind, string[]> = {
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
/** Each format as the number it would give, which is easier to choose from. */
const formatItems = computed<Record<NumberKind, DropdownMenuItem[]>>(() => {
  const items = (kind: NumberKind) => suggestions[kind].map(pattern => ({
    label: formatDocumentNumber({ pattern, digits: state[kind].digits }, {
      code: institution.code,
      date: todayIsoDate(),
      sequence: state[kind].next_number || 1,
    }),
    onSelect: () => {
      state[kind].pattern = pattern;
    },
  }));
  return {
    invoice: items("invoice"),
    receipt: items("receipt"),
  };
});
const resetItems = computed<SelectMenuItem[]>(() => numberResetSchema.options.map((value: NumberReset) => ({
  label: t(`settings.numbering.resets.${value}`),
  value,
})));
const tokens = computed(() => NUMBER_TOKENS.map(token => ({
  token,
  label: t(`settings.numbering.tokens.${token.slice(1, -1)}`),
})));

function addToken(kind: NumberKind, token: string) {
  state[kind].pattern = `${state[kind].pattern}${token}`.slice(0, MAX_NUMBER_PATTERN);
}

const problems = computed<Record<NumberKind, NumberPatternProblem | null>>(() => ({
  invoice: numberPatternProblem(state.invoice.pattern, state.invoice.reset),
  receipt: numberPatternProblem(state.receipt.pattern, state.receipt.reset),
}));
const examples = computed<Record<NumberKind, string>>(() => {
  const example = (kind: NumberKind) => formatDocumentNumber(state[kind], {
    code: institution.code,
    date: todayIsoDate(),
    sequence: state[kind].next_number || 1,
  });
  return {
    invoice: example("invoice"),
    receipt: example("receipt"),
  };
});
const isValid = computed<boolean>(() => kinds.every(kind => !problems.value[kind] && state[kind].next_number >= 1));

async function submit() {
  if (!isValid.value) return;
  const confirmed = await confirm({
    type: "warning",
    title: t("settings.numbering.confirmTitle"),
    description: t("settings.numbering.confirmText"),
    details: kinds.map(kind => ({
      label: t(`settings.numbering.next.${kind}`),
      value: examples.value[kind],
    })),
  });
  if (!confirmed) return;

  const values = (kind: NumberKind) => ({
    ...state[kind],
    // Only a number somebody changed: more invoices may have been issued since the page was opened.
    next_number: state[kind].next_number === numbering[kind].next_number
      ? null
      : state[kind].next_number,
  });
  const result = await run(() => $fetch<{ data: Numbering }>("/api/fees/numbering", {
    method: "PUT",
    body: {
      institution_id: institution.id,
      invoice: values("invoice"),
      receipt: values("receipt"),
    },
  }));
  if (result) emit("saved", result.data);
}
</script>

<template>
  <UForm
    :state="state"
    class="space-y-4"
    @submit="submit"
  >
    <UPageCard
      :title="t('settings.numbering.title')"
      :description="t('settings.numbering.description')"
      variant="naked"
      orientation="horizontal"
    >
      <UButton
        type="submit"
        :label="t('common.save')"
        :loading="pending"
        :disabled="!changed || !isValid"
        class="w-fit lg:ms-auto"
      />
    </UPageCard>

    <UPageCard
      variant="subtle"
      :ui="{ container: 'grid gap-8 lg:grid-cols-2' }"
    >
      <section
        v-for="kind in kinds"
        :key="kind"
        class="min-w-0 space-y-5"
      >
        <div>
          <h3 class="text-base font-semibold text-highlighted">
            {{ t(`settings.numbering.kinds.${kind}`) }}
          </h3>

          <p class="mt-1 text-sm text-muted">
            {{ t(`settings.numbering.next.${kind}`) }}
          </p>

          <p class="break-all text-xl font-semibold tabular-nums text-highlighted">
            {{ problems[kind] ? "—" : examples[kind] }}
          </p>
        </div>

        <UFormField
          :label="t('settings.numbering.format')"
          :name="`${kind}.pattern`"
          :error="problems[kind] ? t(`settings.numbering.problems.${problems[kind]}`) : false"
          required
        >
          <UFieldGroup class="w-full">
            <UInput
              v-model="state[kind].pattern"
              :maxlength="MAX_NUMBER_PATTERN"
              :placeholder="t('placeholders.numberFormat')"
              autocomplete="off"
              class="min-w-0 flex-1"
            />

            <UDropdownMenu
              :items="formatItems[kind]"
              :content="{ align: 'end' }"
            >
              <UButton
                :aria-label="t('settings.numbering.common')"
                color="neutral"
                variant="outline"
                icon="i-lucide-chevron-down"
              />
            </UDropdownMenu>
          </UFieldGroup>

          <div class="mt-2 flex flex-wrap gap-1.5">
            <UButton
              v-for="item in tokens"
              :key="item.token"
              :label="item.label"
              icon="i-lucide-plus"
              color="neutral"
              variant="outline"
              size="xs"
              :disabled="state[kind].pattern.includes(item.token)"
              @click="addToken(kind, item.token)"
            />
          </div>
        </UFormField>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            :label="t('settings.numbering.nextNumber')"
            :name="`${kind}.next_number`"
            required
          >
            <UInputNumber
              v-model="state[kind].next_number"
              :min="1"
              :max="MAX_NEXT_NUMBER"
              :format-options="{ useGrouping: false }"
              :placeholder="t('placeholders.nextNumber')"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('settings.numbering.digits')"
            :name="`${kind}.digits`"
            required
          >
            <UInputNumber
              v-model="state[kind].digits"
              :min="1"
              :max="8"
              :placeholder="t('placeholders.digits')"
              class="w-full"
            />
          </UFormField>
        </div>

        <UFormField
          :label="t('settings.numbering.reset')"
          :name="`${kind}.reset`"
          required
        >
          <USelectMenu
            v-model="state[kind].reset"
            :items="resetItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>
      </section>
    </UPageCard>
  </UForm>
</template>
