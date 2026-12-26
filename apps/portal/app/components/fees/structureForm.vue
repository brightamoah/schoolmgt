<script lang="ts" setup>
import type { AcademicYear, EducationLevel, FeeStructure, Institution } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import type { FeeLineDraft } from "~/utils/feeLines";

const { institution, years, levels, structure = null, copy = false } = defineProps<{
  institution: Institution;
  /** Years that are not closed. */
  years: AcademicYear[];
  levels: EducationLevel[];
  structure?: FeeStructure | null;
  /** Start new fees from `structure` instead of changing it. */
  copy?: boolean;
}>();

const emit = defineEmits<{ saved: [structure: FeeStructure] }>();
const open = defineModel<boolean>("open", { default: false });

const WHOLE_YEAR = "year";
type State = {
  name: string;
  yearId: string | undefined;
  periodId: string;
  dueOn: string;
  levelIds: string[];
  lines: FeeLineDraft[];
};

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();

function defaults(): State {
  const year = years.find(item => item.id === structure?.academic_year_id)
    ?? years.find(item => item.status === "active")
    ?? years[0];
  return {
    name: structure && !copy
      ? structure.name
      : "",
    yearId: year?.id,
    periodId: structure?.academic_period_id ?? WHOLE_YEAR,
    dueOn: structure && !copy
      ? structure.due_on
      : "",
    levelIds: [
      ...(structure?.level_ids ?? []),
    ],
    lines: structure
      ? structure.lines.map(line => ({
          ...newFeeLine(),
          category: line.category,
          description: line.description,
          audience: line.audience,
          amount: line.amount_minor,
        }))
      : [
          {
            ...newFeeLine(),
            description: t("fees.categories.tuition"),
          },
        ],
  };
}
const state = reactive<State>(defaults());
watch(open, (value) => {
  if (value) Object.assign(state, defaults());
});

const yearItems = computed<SelectMenuItem[]>(() => years.map(item => ({ label: item.name, value: item.id })));
const periodItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("fees.structures.wholeYear"),
    value: WHOLE_YEAR,
  },
  ...(years.find(item => item.id === state.yearId)?.periods ?? []).map(item => ({ label: item.name, value: item.id })),
]);
const levelItems = computed<SelectMenuItem[]>(() => levels.map(item => ({ label: item.name, value: item.id })));

watch(periodItems, (items) => {
  if (!items.some(item => typeof item === "object" && item && "value" in item && item.value === state.periodId)) {
    state.periodId = WHOLE_YEAR;
  }
});

const canSubmit = computed<boolean>(() =>
  Boolean(state.name.trim().length >= 2 && state.yearId && state.dueOn) && feeLinesReady(state.lines));

async function submit() {
  if (!canSubmit.value) return;
  if (structure && !(await confirmSave(structure.name))) return;
  const body = {
    institution_id: institution.id,
    academic_year_id: state.yearId,
    academic_period_id: state.periodId === WHOLE_YEAR
      ? null
      : state.periodId,
    name: state.name,
    due_on: state.dueOn,
    level_ids: state.levelIds,
    lines: state.lines.map(line => ({
      category: line.category,
      description: line.description,
      audience: line.audience,
      amount_minor: line.amount,
    })),
  };
  const result = await run(() => structure && !copy
    ? $fetch<{ data: FeeStructure }>(`/api/fees/structures/${structure.id}`, { method: "PUT", body })
    : $fetch<{ data: FeeStructure }>("/api/fees/structures", { method: "POST", body }));
  if (result) {
    open.value = false;
    emit("saved", result.data);
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="structure && !copy ? t('fees.structures.edit') : t('fees.structures.create')"
    :description="t('fees.structures.formDescription')"
    :ui="{ content: 'sm:max-w-4xl' }"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          :label="t('common.name')"
          name="name"
          required
        >
          <UInput
            v-model="state.name"
            :maxlength="80"
            :placeholder="t('fees.structures.namePlaceholder')"
            class="w-full"
          />
        </UFormField>

        <div class="grid gap-4 sm:grid-cols-3">
          <UFormField
            :label="t('fees.structures.year')"
            name="yearId"
            required
          >
            <USelectMenu
              v-model="state.yearId"
              :placeholder="t('placeholders.choose')"
              :items="yearItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('fees.structures.period')"
            name="periodId"
            required
          >
            <USelectMenu
              v-model="state.periodId"
              :placeholder="t('placeholders.choose')"
              :items="periodItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('fees.due')"
            name="dueOn"
            required
          >
            <FormDatePicker
              v-model="state.dueOn"
              :aria-label="t('fees.due')"
            />
          </UFormField>
        </div>

        <UFormField
          :label="t('fees.structures.levels')"
          :description="t('fees.structures.levelsHint')"
          name="levelIds"
        >
          <USelectMenu
            v-model="state.levelIds"
            :items="levelItems"
            value-key="value"
            multiple
            :placeholder="t('fees.structures.allLevels')"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('fees.lines.title')"
          name="lines"
          required
        >
          <FeesLinesEditor
            v-model="state.lines"
            :currency="institution.currency"
            audience
          />
        </UFormField>

        <div class="flex justify-end gap-2 pt-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t('common.save')"
            :loading="pending"
            :disabled="!canSubmit"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
