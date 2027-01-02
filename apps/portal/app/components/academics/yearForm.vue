<script lang="ts" setup>
import type { AcademicYear, Institution, PeriodKind, PeriodStatus } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import type { ConfirmOptions } from "~/composables/useConfirm";
import {
  addDays,
  breakLength,
  datesWithin,
  defaultPeriodPlan,
  findRoomForPeriod,
  hasBreak,
  MAX_YEAR_PERIODS,
  periodKindSchema,
  planPeriods,
  SCHOOL_WEEK,
  startAfterBreak,
} from "@athena/contracts";

const { institution, year = null, years = [], addTerm = false } = defineProps<{
  institution: Institution;
  /** Edit this year; omit to create one. */
  year?: AcademicYear | null;
  /** The school's years, for the vacation between this one and the ones beside it. */
  years?: AcademicYear[];
  /** Open with room made for another term. */
  addTerm?: boolean;
}>();

const emit = defineEmits<{
  saved: [year: AcademicYear];
}>();

const open = defineModel<boolean>("open", { default: false });

/** A term in the form. Its dates are the only truth: every break is worked out from them. */
interface PeriodRow {
  key: number;
  id?: string;
  kind: PeriodKind;
  name: string;
  starts_on: string;
  ends_on: string;
  status: PeriodStatus;
  /** Somebody set the break before this term to nothing, so there is no need to ask again. */
  noBreak: boolean;
}

interface YearState {
  name: string;
  startsOn: string;
  endsOn: string;
  kind: PeriodKind | "none";
  count: number;
}

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { yearBreakLabel, confirmNoBreak } = usePeriodBreaks();
const { run, pending } = useApiAction();

const state = reactive<YearState>({
  name: "",
  startsOn: "",
  endsOn: "",
  kind: "none",
  count: 1,
});
const rows = ref<PeriodRow[]>([]);
const removed = ref<{ id: string; name: string }[]>([]);
/** Choosing how the year is split, instead of changing the terms it already has. */
const splitting = ref<boolean>(true);
/** Dates typed by hand are not planned again when the year's own dates change. */
const touched = ref<boolean>(false);
/** The lengths of the breaks the plan starts from, in school days. */
let plannedBreaks: number[] = [];
let lastKey = 0;

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
const yearDates = computed(() => ({ starts_on: state.startsOn, ends_on: state.endsOn }));
const datesKnown = computed<boolean>(() => isDate(state.startsOn) && isDate(state.endsOn)
  && rows.value.every(row => isDate(row.starts_on) && isDate(row.ends_on)));

function usualBreak(kind: PeriodKind): number {
  const plan = Object.values(defaultPeriodPlan).find(item => item.kind === kind);
  return (plan?.breakWeeks ?? 0) * SCHOOL_WEEK;
}

function breaksOf(periods: { starts_on: string; ends_on: string }[]): number[] {
  return periods.slice(1).map((period, index) => breakLength(periods[index]!, period));
}

function periodName(kind: PeriodKind, index: number, count: number): string {
  const label = t(`academics.periodKinds.${kind}`);
  return count > 1
    ? `${label} ${index + 1}`
    : label;
}

/** Shares the teaching time evenly around the breaks. */
function plan() {
  const { kind, count } = state;
  if (kind === "none" || !isDate(state.startsOn) || !isDate(state.endsOn)) {
    rows.value = [];
    return;
  }
  if (rows.value.length > 1 && datesKnown.value) plannedBreaks = breaksOf(rows.value);
  const breaks = Array.from({ length: count - 1 }, (_, index) => plannedBreaks[index] ?? usualBreak(kind));
  const before = rows.value;
  rows.value = planPeriods(yearDates.value, count, breaks).map((dates, index) => {
    const row = before[index];
    const named = row && row.name !== periodName(row.kind, index, before.length);
    return {
      key: row?.key ?? ++lastKey,
      ...(row?.id
        ? { id: row.id }
        : {}),
      kind,
      name: named
        ? row.name
        : periodName(kind, index, count),
      status: row?.status ?? "planned",
      noBreak: index > 0 && breaks[index - 1] === 0,
      ...dates,
    };
  });
  touched.value = false;
}

/** The year that is starting or under way, or the one after the last year the school planned. */
function suggestYear(): Pick<YearState, "name" | "startsOn" | "endsOn"> {
  const now = new Date();
  const first = now.getMonth() >= 5
    ? now.getFullYear()
    : now.getFullYear() - 1;
  const last = years.toSorted((a, b) => a.starts_on.localeCompare(b.starts_on)).at(-1);
  const startsOn = `${first}-09-01`;
  // 52 weeks later falls on the same weekday.
  const dates = last && last.ends_on >= startsOn
    ? {
        startsOn: addDays(last.starts_on, 364),
        endsOn: addDays(last.ends_on, 364),
      }
    : { startsOn, endsOn: `${first + 1}-07-31` };
  const from = Number(dates.startsOn.slice(0, 4));
  const to = dates.endsOn.slice(0, 4);
  return {
    ...dates,
    name: /\/\d{4}$/.test(last?.name ?? "")
      ? `${from}/${to}`
      : `${from}/${to.slice(2)}`,
  };
}

function reset() {
  removed.value = [];
  rows.value = [];
  touched.value = false;
  const usual = defaultPeriodPlan[institution.calendar_structure];

  if (year && year.periods.length > 0) {
    splitting.value = false;
    rows.value = year.periods.map(period => ({
      key: ++lastKey,
      id: period.id,
      kind: period.kind,
      name: period.name,
      starts_on: period.starts_on,
      ends_on: period.ends_on,
      status: period.status,
      noBreak: false,
    }));
    Object.assign(state, {
      name: year.name,
      startsOn: year.starts_on,
      endsOn: year.ends_on,
      kind: year.periods.at(-1)!.kind,
      count: year.periods.length,
    });
    if (addTerm) addRow();
    return;
  }

  splitting.value = true;
  // Most schools split every year the same way, so the last one is the best suggestion.
  const model = years.find(item => item.id !== year?.id && item.periods.length > 0)?.periods;
  plannedBreaks = model
    ? breaksOf(model)
    : [];
  Object.assign(state, year
    ? { name: year.name, startsOn: year.starts_on, endsOn: year.ends_on }
    : suggestYear(), {
    kind: year && !addTerm
      ? "none"
      : model?.[0]?.kind ?? usual.kind,
    count: model?.length ?? usual.count,
  });
  plan();
}

const beside = computed(() => {
  const others = years.filter(item => item.id !== year?.id).toSorted((a, b) => a.starts_on.localeCompare(b.starts_on));
  return {
    previous: others.findLast(item => item.starts_on < state.startsOn),
    next: others.find(item => item.starts_on > state.startsOn),
  };
});

/** The vacation before this year's first term, when a year came before it. */
const leading = computed<{ name: string; endsOn: string } | null>(() => {
  const { previous } = beside.value;
  const first = rows.value[0];
  const endsOn = previous?.periods.at(-1)?.ends_on ?? previous?.ends_on;
  return previous && endsOn && first && datesKnown.value && endsOn < first.starts_on
    ? { name: previous.name, endsOn }
    : null;
});

/** The vacation after this year's last term, when the next year is planned already. */
const trailing = computed<string | null>(() => {
  const { next } = beside.value;
  const last = rows.value.at(-1);
  const first = next?.periods[0] ?? next;
  return next && first && last && datesKnown.value && last.ends_on < first.starts_on
    ? yearBreakLabel(last, first, next.name)
    : null;
});

/** Terms that touch the edge of the year move with it. */
function setYearDate(edge: "startsOn" | "endsOn", value: string) {
  const before = state[edge];
  state[edge] = value;
  if (!isDate(value)) return;
  if (splitting.value && !touched.value) {
    plan();
    return;
  }
  const row = edge === "startsOn"
    ? rows.value[0]
    : rows.value.at(-1);
  if (!row || row.status === "closed") return;
  if (edge === "startsOn" && row.starts_on === before) row.starts_on = value;
  if (edge === "endsOn" && row.ends_on === before) row.ends_on = value;
}

function setDate(index: number, edge: "starts_on" | "ends_on", value: string) {
  const row = rows.value[index]!;
  if (row[edge] === value) return;
  row[edge] = value;
  touched.value = true;
  const after = edge === "starts_on"
    ? row
    : rows.value[index + 1];
  if (after) after.noBreak = false;
}

/** A break is where the next term starts, so choosing one is the same as typing that date. */
function setBreak(index: number, schoolDays: number) {
  const row = rows.value[index]!;
  row.starts_on = startAfterBreak(rows.value[index - 1]!.ends_on, schoolDays);
  row.noBreak = schoolDays === 0;
  touched.value = true;
}

function setLeadingBreak(schoolDays: number) {
  const row = rows.value[0];
  if (!row || !leading.value) return;
  const startsOn = startAfterBreak(leading.value.endsOn, schoolDays);
  if (row.starts_on === state.startsOn || startsOn < state.startsOn) state.startsOn = startsOn;
  row.starts_on = startsOn;
  touched.value = true;
}

function setKind(kind: PeriodKind | "none") {
  state.kind = kind;
  if (splitting.value) {
    if (rows.value.length > 0 && kind !== "none") renameRows(kind);
    else plan();
    return;
  }
  if (kind !== "none") renameRows(kind);
}

/** Gives every open term the new type, and its usual name when it still has one. */
function renameRows(kind: PeriodKind) {
  const count = rows.value.length;
  rows.value = rows.value.map((row, index) => (row.status === "closed"
    ? row
    : {
        ...row,
        kind,
        name: row.name === periodName(row.kind, index, count)
          ? periodName(kind, index, count)
          : row.name,
      }));
}

function setCount(count: number | null | undefined) {
  if (typeof count !== "number") return;
  state.count = count;
  plan();
}

const room = computed(() => (datesKnown.value && state.kind !== "none" && rows.value.length < MAX_YEAR_PERIODS
  ? findRoomForPeriod(yearDates.value, rows.value, usualBreak(state.kind))
  : null));

function addRow() {
  const kind = state.kind;
  if (!room.value || kind === "none") return;
  const names = new Set(rows.value.map(row => row.name));
  const number = Array.from({ length: MAX_YEAR_PERIODS + 1 }, (_, index) => index)
    .find(index => !names.has(periodName(kind, index, 2))) ?? rows.value.length;
  rows.value = [
    ...rows.value,
    {
      key: ++lastKey,
      kind,
      name: periodName(kind, number, 2),
      status: "planned" as const,
      noBreak: false,
      ...room.value,
    },
  ].sort((a, b) => a.starts_on.localeCompare(b.starts_on));
}

function removeRow(index: number) {
  const [row] = rows.value.splice(index, 1);
  if (row?.id) removed.value.push({ id: row.id, name: row.name });
  const next = rows.value[index];
  if (next) next.noBreak = false;
  if (rows.value.length === 0) {
    splitting.value = true;
    state.kind = "none";
  }
}

const canEvenOut = computed<boolean>(() => touched.value
  && rows.value.length > 1
  && datesKnown.value
  && rows.value.every(row => row.status === "planned"));

function evenOut() {
  const planned = planPeriods(yearDates.value, rows.value.length, breaksOf(rows.value));
  if (planned.length === 0) return;
  rows.value = rows.value.map((row, index) => ({
    ...row,
    ...planned[index]!,
  }));
  touched.value = false;
}

/** The first term whose dates cannot be saved. */
const problem = computed<PeriodRow | null>(() => rows.value.find((row, index) => {
  const before = rows.value[index - 1];
  return !isDate(row.starts_on)
    || !isDate(row.ends_on)
    || row.ends_on < row.starts_on
    || !datesWithin(row, yearDates.value)
    || (before && row.starts_on <= before.ends_on);
}) ?? null);
const tooShort = computed<boolean>(() => splitting.value && state.kind !== "none" && rows.value.length === 0);

/** A break can be shown and changed while the dates around it make sense. */
function breakBefore(index: number): string | null {
  const before = rows.value[index - 1];
  const row = rows.value[index];
  return before && row && isDate(before.ends_on) && isDate(row.starts_on) && before.ends_on < row.starts_on
    ? before.ends_on
    : null;
}

const kindItems = computed<SelectMenuItem[]>(() => [
  ...(splitting.value
    ? [
        {
          label: t("academics.years.form.splitNone"),
          value: "none",
        },
      ]
    : []),
  ...periodKindSchema.options.map(kind => ({
    label: t(`academics.periodKinds.${kind}`),
    value: kind,
  })),
]);

/** Terms that follow each other without a vacation, unless that was chosen or already so. */
async function confirmBreaks(): Promise<boolean> {
  for (const [index, next] of rows.value.entries()) {
    const previous = rows.value[index - 1];
    if (!previous || next.noBreak || hasBreak(previous, next)) continue;
    const saved = year?.periods.findIndex(period => period.id === next.id) ?? -1;
    const savedBefore = year?.periods[saved - 1];
    if (savedBefore && savedBefore.id === previous.id && !hasBreak(savedBefore, year!.periods[saved]!)) continue;
    if (!(await confirmNoBreak(previous.name, next.name))) return false;
  }
  return true;
}

async function submit() {
  if (problem.value || tooShort.value || !(await confirmBreaks())) return;
  const details: ConfirmOptions["details"] = removed.value.length > 0
    ? [
        {
          label: t("academics.years.form.removed"),
          value: removed.value.map(item => item.name).join(", "),
        },
      ]
    : undefined;
  if (year && !(await confirmSave(year.name, details))) return;

  const body = {
    name: state.name,
    starts_on: state.startsOn,
    ends_on: state.endsOn,
    periods: rows.value.map(({ id, kind, name, starts_on, ends_on }) => ({
      ...(id
        ? { id }
        : {}),
      kind,
      name,
      starts_on,
      ends_on,
    })),
  };

  const result = await run(() => (year
    ? $fetch<{ data: AcademicYear }>(`/api/academics/years/${year.id}`, {
        method: "PUT",
        body: {
          ...body,
          removed_period_ids: removed.value.map(item => item.id),
        },
      })
    : $fetch<{ data: AcademicYear }>("/api/academics/years", {
        method: "POST",
        body: { ...body, institution_id: institution.id },
      })));

  if (result) {
    emit("saved", result.data);
    open.value = false;
  }
}

watch(open, (value) => {
  if (value) reset();
}, { immediate: true });
</script>

<template>
  <UModal
    v-model:open="open"
    :title="year ? t('academics.years.edit') : t('academics.years.add')"
    :ui="{ content: 'sm:max-w-3xl' }"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-6"
        @submit="submit"
      >
        <div class="grid gap-4 sm:grid-cols-3">
          <UFormField
            :label="t('academics.years.form.name')"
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

          <UFormField
            :label="t('academics.years.form.startsOn')"
            name="startsOn"
            required
          >
            <FormDatePicker
              :model-value="state.startsOn"
              required
              @update:model-value="value => setYearDate('startsOn', value)"
            />
          </UFormField>

          <UFormField
            :label="t('academics.years.form.endsOn')"
            name="endsOn"
            required
          >
            <FormDatePicker
              :model-value="state.endsOn"
              :min="state.startsOn"
              required
              @update:model-value="value => setYearDate('endsOn', value)"
            />
          </UFormField>

          <UFormField
            :label="splitting ? t('academics.years.form.split') : t('academics.periods.form.kind')"
            name="kind"
          >
            <USelectMenu
              :model-value="state.kind"
              :items="kindItems"
              value-key="value"
              class="w-full"
              @update:model-value="(value: string) => setKind(value as PeriodKind | 'none')"
            />
          </UFormField>

          <UFormField
            v-if="splitting && state.kind !== 'none'"
            :label="t('academics.years.form.count')"
            name="count"
            required
          >
            <UInputNumber
              :model-value="state.count"
              :placeholder="t('placeholders.splitCount')"
              :min="1"
              :max="MAX_YEAR_PERIODS"
              class="w-full"
              @update:model-value="setCount"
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

        <section
          v-if="rows.length > 0"
          class="space-y-3"
        >
          <div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div class="space-y-1">
              <h3 class="text-base font-semibold text-highlighted">
                {{ t("academics.years.form.plan") }}
              </h3>

              <p class="text-sm text-muted">
                {{ t("academics.years.form.planHint") }}
              </p>
            </div>

            <UButton
              v-if="canEvenOut"
              :label="t('academics.years.form.evenOut')"
              icon="i-lucide-align-horizontal-distribute-center"
              color="neutral"
              variant="outline"
              size="sm"
              @click="evenOut"
            />
          </div>

          <AcademicsBreakField
            v-if="leading"
            :label="t('academics.breaks.after', { name: leading.name })"
            :name="rows[0]!.name"
            :before="leading.endsOn"
            :after="rows[0]!.starts_on"
            :disabled="rows[0]!.status === 'closed'"
            @change="setLeadingBreak"
          />

          <ol>
            <li
              v-for="(row, index) in rows"
              :key="row.key"
            >
              <AcademicsBreakField
                v-if="breakBefore(index)"
                :label="t('academics.breaks.label')"
                :name="row.name"
                :before="breakBefore(index)!"
                :after="row.starts_on"
                :disabled="row.status === 'closed'"
                @change="days => setBreak(index, days)"
              />

              <div
                class="grid items-center gap-2"
                :class="[
                  splitting ? 'sm:grid-cols-[9rem_1fr_1fr]' : 'grid-cols-[1fr_auto] sm:grid-cols-[9rem_1fr_1fr_2.25rem]',
                  { 'pt-3': index > 0 && !breakBefore(index) },
                ]"
              >
                <UInput
                  v-model="row.name"
                  :placeholder="t('placeholders.term')"
                  :maxlength="40"
                  :disabled="row.status === 'closed'"
                  :aria-label="t('academics.years.form.termName', { number: index + 1 })"
                  required
                  :class="{ 'max-sm:col-span-2': !splitting && row.status !== 'planned' }"
                />

                <UButton
                  v-if="!splitting && row.status === 'planned'"
                  icon="i-lucide-trash-2"
                  color="error"
                  variant="ghost"
                  class="size-9 justify-center sm:order-last"
                  :aria-label="t('academics.years.form.remove', { name: row.name })"
                  @click="removeRow(index)"
                />

                <span
                  v-else-if="!splitting"
                  class="hidden sm:order-last sm:block"
                />

                <div
                  class="grid grid-cols-2 gap-2 sm:contents"
                  :class="{ 'col-span-2': !splitting }"
                >
                  <FormDatePicker
                    :model-value="row.starts_on"
                    :min="state.startsOn"
                    :max="state.endsOn"
                    :disabled="row.status === 'closed'"
                    :aria-label="t('academics.years.form.starts', { name: row.name })"
                    required
                    @update:model-value="value => setDate(index, 'starts_on', value)"
                  />

                  <FormDatePicker
                    :model-value="row.ends_on"
                    :min="state.startsOn"
                    :max="state.endsOn"
                    :disabled="row.status === 'closed'"
                    :aria-label="t('academics.years.form.ends', { name: row.name })"
                    required
                    @update:model-value="value => setDate(index, 'ends_on', value)"
                  />
                </div>
              </div>
            </li>
          </ol>

          <p
            v-if="trailing"
            class="flex items-center gap-2 pt-1 text-sm text-muted"
          >
            <UIcon
              name="i-lucide-luggage"
              class="size-4 shrink-0 text-primary"
            />
            {{ trailing }}
          </p>

          <UAlert
            v-if="problem"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="t('academics.years.form.planOrder', { name: problem.name })"
          />

          <div
            v-if="!splitting"
            class="flex flex-wrap items-center gap-x-3 gap-y-2"
          >
            <UButton
              :label="t('academics.periods.add')"
              icon="i-lucide-plus"
              color="neutral"
              variant="outline"
              :disabled="!room"
              @click="addRow"
            />

            <p
              v-if="!room && !problem"
              class="text-sm text-muted"
            >
              {{ t("academics.years.form.noRoom") }}
            </p>
          </div>
        </section>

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
