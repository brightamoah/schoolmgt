<script lang="ts" setup>
import type { Institution, KindNumbering, Numbering, NumberKind, NumberPatternProblem, NumberReset } from "@athena/contracts";
import type { AccordionItem, SelectMenuItem } from "@nuxt/ui";
import {
  DEFAULT_NUMBER_FORMATS,
  formatDocumentNumber,
  MAX_NEXT_NUMBER,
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
const kindIcons: Record<NumberKind, string> = {
  admission: "i-lucide-id-card",
  application: "i-lucide-inbox",
  staff: "i-lucide-badge-check",
  invoice: "i-lucide-file-text",
  receipt: "i-lucide-receipt",
};

const openKinds = ref<string[]>([]);
const savingKind = ref<NumberKind | null>(null);

const state = reactive<Numbering>({
  admission: { ...numbering.admission },
  application: { ...numbering.application },
  staff: { ...numbering.staff },
  invoice: { ...numbering.invoice },
  receipt: { ...numbering.receipt },
});

// Loaded again in the background: a kind nobody is editing takes the new values, such as a next number
// that moved on because something was issued.
watch(() => numbering, (value, previous) => {
  for (const kind of kinds) {
    if (!differs(state[kind], previous[kind])) Object.assign(state[kind], value[kind]);
    // Only the format is being edited: the number still counts on.
    else if (state[kind].next_number === previous[kind].next_number) state[kind].next_number = value[kind].next_number;
  }
});

function differs(a: KindNumbering, b: KindNumbering): boolean {
  return a.pattern !== b.pattern
    || a.digits !== b.digits
    || a.reset !== b.reset
    || a.next_number !== b.next_number;
}

function isKindChanged(kind: NumberKind): boolean {
  return differs(state[kind], numbering[kind]);
}

function isCustomFormat(kind: NumberKind): boolean {
  const saved = numbering[kind];
  const fallback = DEFAULT_NUMBER_FORMATS[kind];
  return saved.pattern !== fallback.pattern
    || saved.digits !== fallback.digits
    || saved.reset !== fallback.reset;
}

function matchesDefault(kind: NumberKind): boolean {
  const current = state[kind];
  const fallback = DEFAULT_NUMBER_FORMATS[kind];
  return current.pattern === fallback.pattern
    && current.digits === fallback.digits
    && current.reset === fallback.reset;
}

const anyChanged = computed<boolean>(() => kinds.some(isKindChanged));
useUnsavedChanges(() => anyChanged.value);

const resetItems = computed<SelectMenuItem[]>(() =>
  numberResetSchema.options.map((value: NumberReset) => ({
    label: t(`settings.numbering.resets.${value}`),
    value,
  })));

const problems = computed<Record<NumberKind, NumberPatternProblem | null>>(() => ({
  admission: numberPatternProblem(state.admission.pattern, state.admission.reset, "admission"),
  application: numberPatternProblem(state.application.pattern, state.application.reset, "application"),
  staff: numberPatternProblem(state.staff.pattern, state.staff.reset, "staff"),
  invoice: numberPatternProblem(state.invoice.pattern, state.invoice.reset, "invoice"),
  receipt: numberPatternProblem(state.receipt.pattern, state.receipt.reset, "receipt"),
}));

const examples = computed<Record<NumberKind, string>>(() => {
  const example = (kind: NumberKind) => {
    const number = formatDocumentNumber(state[kind], {
      code: institution.code,
      date: todayIsoDate(),
      sequence: state[kind].next_number || 1,
    });
    // Admission numbers are kept in capitals.
    return kind === "admission"
      ? number.toUpperCase()
      : number;
  };
  return {
    admission: example("admission"),
    application: example("application"),
    staff: example("staff"),
    invoice: example("invoice"),
    receipt: example("receipt"),
  };
});

interface NumberingAccordionItem extends AccordionItem {
  kind: NumberKind;
}

const items = computed<NumberingAccordionItem[]>(() =>
  kinds.map(kind => ({
    value: kind,
    kind,
    label: t(`settings.numbering.kinds.${kind}`),
    icon: kindIcons[kind],
  })));

function isKindValid(kind: NumberKind): boolean {
  return !problems.value[kind] && state[kind].next_number >= 1;
}

function resetToDefault(kind: NumberKind) {
  Object.assign(state[kind], DEFAULT_NUMBER_FORMATS[kind]);
}

function discardKind(kind: NumberKind) {
  Object.assign(state[kind], numbering[kind]);
}

async function saveKind(kind: NumberKind) {
  if (!isKindChanged(kind) || !isKindValid(kind)) return;
  const confirmed = await confirm({
    type: "warning",
    title: t("settings.numbering.confirmTitle"),
    description: t("settings.numbering.confirmText"),
    details: [
      {
        label: t(`settings.numbering.next.${kind}`),
        value: examples.value[kind],
      },
    ],
  });
  if (!confirmed) return;

  savingKind.value = kind;
  try {
    const result = await run(() => $fetch<{ data: Numbering }>("/api/admin/numbering", {
      method: "PUT",
      body: {
        institution_id: institution.id,
        [kind]: {
          ...state[kind],
          // Only send next_number when edited: new records may have been numbered since the page opened.
          next_number: state[kind].next_number === numbering[kind].next_number
            ? null
            : state[kind].next_number,
        },
      },
    }));
    if (result) {
      Object.assign(state[kind], result.data[kind]);
      emit("saved", result.data);
      openKinds.value = openKinds.value.filter(value => value !== kind);
    }
  }
  finally {
    savingKind.value = null;
  }
}
</script>

<template>
  <div class="space-y-4">
    <UPageCard
      :title="t('settings.numbering.title')"
      :description="t('settings.numbering.description')"
      variant="naked"
    />

    <section class="surface overflow-hidden">
      <UAccordion
        v-model="openKinds"
        :items="items"
        type="multiple"
        :ui="{
          item: 'border-b border-default last:border-b-0',
          trigger: 'px-4 py-3.5 sm:px-5 hover:bg-muted/35 transition-colors',
          leadingIcon: 'size-4.5 text-primary',
          body: 'px-4 pb-5 pt-2 sm:px-5',
        }"
      >
        <template #default="{ item }">
          <span class="flex w-full flex-col gap-1 pe-2 text-start sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <span class="flex flex-wrap items-center gap-2">
              <span class="font-medium text-highlighted">{{ item.label }}</span>

              <UBadge
                v-if="isKindChanged(item.kind)"
                :label="t('settings.numbering.unsaved')"
                color="warning"
                variant="subtle"
                size="sm"
              />

              <UBadge
                v-else-if="isCustomFormat(item.kind)"
                :label="t('settings.numbering.custom')"
                color="neutral"
                variant="subtle"
                size="sm"
              />
            </span>

            <span class="flex flex-wrap items-center gap-2 sm:justify-end">
              <span class="break-all text-sm font-semibold tabular-nums text-highlighted">
                {{ problems[item.kind] ? "—" : examples[item.kind] }}
              </span>

              <span class="hidden text-xs font-normal text-muted md:inline">
                · {{ t(`settings.numbering.resetShort.${state[item.kind].reset}`) }}
              </span>
            </span>
          </span>
        </template>

        <template #body="{ item }">
          <UForm
            :state="state[item.kind]"
            class="space-y-5 pt-2"
            @submit="saveKind(item.kind)"
          >
            <UFormField
              :label="t('settings.numbering.format')"
              name="pattern"
              :error="problems[item.kind] ? t(`settings.numbering.problems.${problems[item.kind]}`) : false"
              required
            >
              <SettingsNumberPatternBuilder
                v-model="state[item.kind].pattern"
                :institution="institution"
                :kind="item.kind"
                :digits="state[item.kind].digits"
                :next-number="state[item.kind].next_number"
                :disabled="pending"
              />
            </UFormField>

            <div class="grid gap-4 sm:grid-cols-3">
              <UFormField
                :label="t('settings.numbering.nextNumber')"
                name="next_number"
                required
              >
                <UInputNumber
                  v-model="state[item.kind].next_number"
                  :min="1"
                  :max="MAX_NEXT_NUMBER"
                  :format-options="{ useGrouping: false }"
                  :placeholder="t('placeholders.nextNumber')"
                  :disabled="pending"
                  class="w-full"
                />
              </UFormField>

              <UFormField
                :label="t('settings.numbering.digits')"
                name="digits"
                required
              >
                <UInputNumber
                  v-model="state[item.kind].digits"
                  :min="1"
                  :max="8"
                  :placeholder="t('placeholders.digits')"
                  :disabled="pending"
                  class="w-full"
                />
              </UFormField>

              <UFormField
                :label="t('settings.numbering.reset')"
                name="reset"
                required
              >
                <USelectMenu
                  v-model="state[item.kind].reset"
                  :items="resetItems"
                  value-key="value"
                  :disabled="pending"
                  class="w-full"
                />
              </UFormField>
            </div>

            <div class="flex flex-col gap-3 border-t border-default pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div class="min-w-0">
                <p class="text-xs text-muted">
                  {{ t(`settings.numbering.next.${item.kind}`) }}
                </p>

                <p class="break-all text-base font-semibold tabular-nums text-highlighted">
                  {{ problems[item.kind] ? "—" : examples[item.kind] }}
                </p>
              </div>

              <div class="flex flex-wrap items-center gap-2 sm:justify-end">
                <UButton
                  :label="t('settings.numbering.useDefault')"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  :disabled="matchesDefault(item.kind) || pending"
                  @click="resetToDefault(item.kind)"
                />

                <UButton
                  v-if="isKindChanged(item.kind)"
                  :label="t('common.cancel')"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  :disabled="pending"
                  @click="discardKind(item.kind)"
                />

                <UButton
                  type="submit"
                  :label="t('common.save')"
                  size="sm"
                  :loading="pending && savingKind === item.kind"
                  :disabled="!isKindChanged(item.kind) || !isKindValid(item.kind) || pending"
                />
              </div>
            </div>
          </UForm>
        </template>
      </UAccordion>
    </section>
  </div>
</template>
