<script lang="ts" setup>
import type { AcademicYear, Institution, PeriodKind } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { datesWithin, defaultPeriodPlan, hasBreak, periodKindSchema, planPeriods } from "@athena/contracts";

const { institution, year = null } = defineProps<{
  institution: Institution;
  /** Edit this year; omit to create one. */
  year?: AcademicYear | null;
}>();

const emit = defineEmits<{
  saved: [year: AcademicYear];
}>();

const open = defineModel<boolean>("open", { default: false });

interface PlannedPeriod {
  name: string;
  starts_on: string;
  ends_on: string;
}

interface YearState {
  name: string;
  startsOn: string;
  endsOn: string;
  splitKind: PeriodKind | "none";
  splitCount: number;
  breakWeeks: number;
}

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { breakLabel, confirmNoBreak } = usePeriodBreaks();
const { run, pending } = useApiAction();

function defaults(): YearState {
  if (year) {
    return {
      name: year.name,
      startsOn: year.starts_on,
      endsOn: year.ends_on,
      splitKind: "none",
      splitCount: 1,
      breakWeeks: 0,
    };
  }
  // Suggest the school year that is starting or under way; the dates are easy to change.
  const now = new Date();
  const startYear = now.getMonth() >= 5
    ? now.getFullYear()
    : now.getFullYear() - 1;
  const plan = defaultPeriodPlan[institution.calendar_structure];
  return {
    name: `${startYear}/${String((startYear + 1) % 100).padStart(2, "0")}`,
    startsOn: `${startYear}-09-01`,
    endsOn: `${startYear + 1}-07-31`,
    splitKind: plan.kind,
    splitCount: plan.count,
    breakWeeks: plan.breakWeeks,
  };
}

const state = reactive<YearState>(defaults());

watch(open, (value) => {
  if (value) Object.assign(state, defaults());
});

const periods = ref<PlannedPeriod[]>([]);

/** Suggests the dates again whenever the plan changes; people then adjust them one by one. */
function plan() {
  const kind = state.splitKind;
  if (year || kind === "none" || !state.startsOn || !state.endsOn) {
    periods.value = [];
    return;
  }
  const label = t(`academics.periodKinds.${kind}`);
  periods.value = planPeriods(
    { starts_on: state.startsOn, ends_on: state.endsOn },
    state.splitCount,
    state.splitCount > 1
      ? state.breakWeeks
      : 0,
  ).map((dates, index) => ({
    ...dates,
    name: state.splitCount > 1
      ? `${label} ${index + 1}`
      : label,
  }));
}
watch(
  () => [
    state.startsOn,
    state.endsOn,
    state.splitKind,
    state.splitCount,
    state.breakWeeks,
  ],
  plan,
  { immediate: true },
);

/** The first term whose dates cannot be saved. */
const problem = computed<PlannedPeriod | null>(() => periods.value.find((period, index) => {
  const before = periods.value[index - 1];
  return period.ends_on < period.starts_on
    || !datesWithin(period, { starts_on: state.startsOn, ends_on: state.endsOn })
    || (before && period.starts_on <= before.ends_on);
}) ?? null);
const tooShort = computed<boolean>(() => !year && state.splitKind !== "none" && periods.value.length === 0);

const splitItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("academics.years.form.splitNone"),
    value: "none",
  },
  ...periodKindSchema.options.map(kind => ({
    label: t(`academics.periodKinds.${kind}`),
    value: kind,
  })),
]);

const breakItems = computed<SelectMenuItem[]>(() => Array.from({ length: 13 }, (_, count) => ({
  label: t("academics.years.form.breakWeeksUnit", { count }, count),
  value: count,
})));

async function submit() {
  if (problem.value || tooShort.value) return;
  if (year && !(await confirmSave(year.name))) return;
  // Choosing no break at all is already a decision; a break that disappeared while editing is not.
  if (state.breakWeeks > 0) {
    for (const [index, next] of periods.value.entries()) {
      const previous = periods.value[index - 1];
      if (previous && !hasBreak(previous, next) && !(await confirmNoBreak(previous.name, next.name))) return;
    }
  }
  const body = {
    name: state.name,
    starts_on: state.startsOn,
    ends_on: state.endsOn,
  };

  const result = await run(() => (year
    ? $fetch<{ data: AcademicYear }>(`/api/academics/years/${year.id}`, { method: "PUT", body })
    : $fetch<{ data: AcademicYear }>("/api/academics/years", {
        method: "POST",
        body: {
          ...body,
          institution_id: institution.id,
          periods: periods.value.map(period => ({ ...period, kind: state.splitKind })),
        },
      })));

  if (result) {
    emit("saved", result.data);
    open.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="year ? t('academics.years.edit') : t('academics.years.add')"
    :ui="year ? undefined : { content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          :label="t('academics.years.form.name')"
          :description="t('academics.years.form.nameHint')"
          name="name"
          required
        >
          <UInput
            v-model="state.name"
            :placeholder="t('placeholders.year')"
            :minlength="2"
            :maxlength="40"
            required
            class="w-full"
          />
        </UFormField>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            :label="t('academics.years.form.startsOn')"
            name="startsOn"
            required
          >
            <FormDatePicker
              v-model="state.startsOn"
              required
            />
          </UFormField>

          <UFormField
            :label="t('academics.years.form.endsOn')"
            name="endsOn"
            required
          >
            <FormDatePicker
              v-model="state.endsOn"
              :min="state.startsOn"
              required
            />
          </UFormField>
        </div>

        <div
          v-if="!year"
          v-auto-animate
          class="grid gap-4 sm:grid-cols-[1fr_8rem_10rem]"
        >
          <UFormField
            :label="t('academics.years.form.split')"
            name="splitKind"
          >
            <USelectMenu
              v-model="state.splitKind"
              :items="splitItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField
            v-if="state.splitKind !== 'none'"
            :label="t('academics.years.form.count')"
            name="splitCount"
            required
          >
            <UInputNumber
              v-model="state.splitCount"
              :placeholder="t('placeholders.splitCount')"
              :min="1"
              :max="12"
              class="w-full"
            />
          </UFormField>

          <UFormField
            v-if="state.splitKind !== 'none' && state.splitCount > 1"
            :label="t('academics.years.form.breakWeeks')"
            name="breakWeeks"
            required
          >
            <USelectMenu
              v-model="state.breakWeeks"
              :items="breakItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>
        </div>

        <UAlert
          v-if="tooShort"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="t('academics.years.form.tooShort')"
        />

        <fieldset
          v-if="periods.length > 0"
          class="space-y-3"
        >
          <legend class="text-base font-semibold text-highlighted">
            {{ t("academics.years.form.plan") }}
          </legend>

          <p class="text-sm text-muted">
            {{ t("academics.years.form.planHint") }}
          </p>

          <ol>
            <li
              v-for="(period, index) in periods"
              :key="index"
            >
              <p
                v-if="index > 0"
                class="flex items-center gap-2 py-2 text-xs text-muted sm:ps-28"
              >
                <UIcon
                  :name="hasBreak(periods[index - 1]!, period) ? 'i-lucide-luggage' : 'i-lucide-triangle-alert'"
                  class="size-4"
                  :class="hasBreak(periods[index - 1]!, period) ? 'text-primary' : 'text-warning'"
                />
                {{ breakLabel(periods[index - 1]!, period) }}
              </p>

              <div class="grid items-center gap-2 sm:grid-cols-[6.25rem_1fr_1fr]">
                <span class="text-sm font-medium text-highlighted">{{ period.name }}</span>

                <FormDatePicker
                  v-model="period.starts_on"
                  :min="state.startsOn"
                  :max="state.endsOn"
                  :aria-label="t('academics.years.form.starts', { name: period.name })"
                  required
                />

                <FormDatePicker
                  v-model="period.ends_on"
                  :min="state.startsOn"
                  :max="state.endsOn"
                  :aria-label="t('academics.years.form.ends', { name: period.name })"
                  required
                />
              </div>
            </li>
          </ol>

          <UAlert
            v-if="problem"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="t('academics.years.form.planOrder', { name: problem.name })"
          />
        </fieldset>

        <div class="flex justify-end gap-2 pt-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="year ? t('common.save') : t('common.create')"
            :loading="pending"
            :disabled="Boolean(problem) || tooShort"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
