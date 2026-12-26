<script lang="ts" setup>
import type { AcademicPeriod, AcademicYear, PeriodKind } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { addDays, defaultPeriodPlan, hasBreak, isoWeekday, periodKindSchema } from "@athena/contracts";

const { year, period = null } = defineProps<{
  year: AcademicYear;
  /** Edit this period; omit to add one. */
  period?: AcademicPeriod | null;
}>();

const emit = defineEmits<{
  saved: [year: AcademicYear];
}>();

const open = defineModel<boolean>("open", { default: false });

interface PeriodState {
  kind: PeriodKind;
  name: string;
  startsOn: string;
  endsOn: string;
}

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { confirmNoBreak } = usePeriodBreaks();
const { run, pending } = useApiAction();

/** The Monday after a usual vacation, or the next free day when the year ends sooner. */
function startAfterBreak(last: AcademicPeriod): string {
  const plan = Object.values(defaultPeriodPlan).find(item => item.kind === last.kind);
  const next = addDays(last.ends_on, (plan?.breakWeeks ?? 0) * 7 + 1);
  const monday = addDays(next, (8 - isoWeekday(next)) % 7);
  if (monday <= year.ends_on) return monday;
  return last.ends_on < year.ends_on
    ? addDays(last.ends_on, 1)
    : year.ends_on;
}

function defaults(): PeriodState {
  if (period) {
    return {
      kind: period.kind,
      name: period.name,
      startsOn: period.starts_on,
      endsOn: period.ends_on,
    };
  }
  const last = year.periods.at(-1);
  const kind = last?.kind ?? "term";
  return {
    kind,
    name: `${t(`academics.periodKinds.${kind}`)} ${year.periods.length + 1}`,
    startsOn: last
      ? startAfterBreak(last)
      : year.starts_on,
    endsOn: year.ends_on,
  };
}

const state = reactive<PeriodState>(defaults());

watch(open, (value) => {
  if (value) Object.assign(state, defaults());
});

const kindItems = computed<SelectMenuItem[]>(() =>
  periodKindSchema.options.map(kind => ({
    label: t(`academics.periodKinds.${kind}`),
    value: kind,
  })),
);

/** Asks when the new dates leave no vacation beside a term, unless it already was like that. */
async function confirmDates(): Promise<boolean> {
  const dates = {
    name: state.name,
    starts_on: state.startsOn,
    ends_on: state.endsOn,
  };
  const others = year.periods.filter(item => item.id !== period?.id);
  const previous = others.findLast(item => item.ends_on < dates.starts_on);
  const next = others.find(item => item.starts_on > dates.ends_on);
  if (previous && !hasBreak(previous, dates) && (!period || hasBreak(previous, period))) {
    return confirmNoBreak(previous.name, dates.name);
  }
  if (next && !hasBreak(dates, next) && (!period || hasBreak(period, next))) {
    return confirmNoBreak(dates.name, next.name);
  }
  return period
    ? confirmSave(period.name)
    : true;
}

async function submit() {
  if (!(await confirmDates())) return;
  const body = {
    kind: state.kind,
    name: state.name,
    starts_on: state.startsOn,
    ends_on: state.endsOn,
  };
  const result = await run(() => (period
    ? $fetch<{ data: AcademicYear }>(`/api/academics/years/${year.id}/periods/${period.id}`, { method: "PUT", body })
    : $fetch<{ data: AcademicYear }>(`/api/academics/years/${year.id}/periods`, { method: "POST", body })));

  if (result) {
    emit("saved", result.data);
    open.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="period ? t('academics.periods.edit') : t('academics.periods.add')"
    :description="year.name"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            :label="t('academics.periods.form.kind')"
            name="kind"
            required
          >
            <USelectMenu
              v-model="state.kind"
              :items="kindItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('academics.periods.form.name')"
            name="name"
            required
          >
            <UInput
              v-model="state.name"
              :placeholder="t('placeholders.term')"
              :maxlength="40"
              required
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('academics.periods.form.startsOn')"
            name="startsOn"
            required
          >
            <FormDatePicker
              v-model="state.startsOn"
              :min="year.starts_on"
              :max="year.ends_on"
              required
            />
          </UFormField>

          <UFormField
            :label="t('academics.periods.form.endsOn')"
            name="endsOn"
            required
          >
            <FormDatePicker
              v-model="state.endsOn"
              :min="state.startsOn"
              :max="year.ends_on"
              required
            />
          </UFormField>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="period ? t('common.save') : t('common.add')"
            :loading="pending"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
