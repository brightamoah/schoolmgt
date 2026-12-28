<script lang="ts" setup>
import type { Institution, SchoolDay, SlotKind, SlotProblem } from "@athena/contracts";
import type { CheckboxGroupItem, SelectMenuItem } from "@nuxt/ui";
import { slotKindSchema, slotProblems } from "@athena/contracts";

const { institution } = defineProps<{ institution: Institution }>();
definePageMeta({
  middleware: ["auth", "permission"],
  permission: "schedule.manage",
});
const { t, locale } = useI18n();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();

type SlotDraft = { key: number; id: string | null; name: string; kind: SlotKind; starts_at: string; ends_at: string };

const { data, error, refresh } = useFetch<{ data: SchoolDay }>("/api/schedule/day", {
  method: "GET",
  key: () => `schedule-day-${institution.id}`,
  query: {
    institution_id: computed(() => institution.id),
  },
  lazy: true,
  // The form is a copy of the data, which a server render would send before it is filled.
  server: false,
});

let nextKey = 0;
const weekdays = ref<number[]>([]);
const slots = ref<SlotDraft[]>([]);
const saved = ref<string>("");

function snapshot(): string {
  return JSON.stringify([
    [...weekdays.value].sort(),
    slots.value.map(({ key: _, ...slot }) => slot),
  ]);
}
function reset(day: SchoolDay) {
  weekdays.value = [...day.weekdays];
  slots.value = day.slots.map(slot => ({ ...slot, key: nextKey++ }));
  saved.value = snapshot();
}
watch(() => data.value?.data, (day) => {
  if (day) reset(day);
}, { immediate: true });

const changed = computed<boolean>(() => saved.value !== "" && snapshot() !== saved.value);
useUnsavedChanges(() => changed.value);

const weekdayItems = computed<CheckboxGroupItem[]>(() =>
  Array.from({ length: 7 }, (_, index) => ({
    label: weekdayName(index + 1, locale.value),
    value: String(index + 1),
  })));
const checkedDays = computed<string[]>({
  get: () => weekdays.value.map(String),
  set: (values) => {
    weekdays.value = values.map(Number);
  },
});
const kindItems = computed<SelectMenuItem[]>(() =>
  slotKindSchema.options.map(value => ({
    label: t(`schedule.day.kinds.${value}`),
    value,
  })));

const problems = computed<Map<number, SlotProblem["reason"]>>(() =>
  new Map(slotProblems(slots.value).map(item => [item.index, item.reason])));
const ready = computed<boolean>(() =>
  weekdays.value.length > 0
  && slots.value.length > 0
  && problems.value.size === 0
  && slots.value.every(slot => slot.name.trim() && slot.starts_at && slot.ends_at));

/** The day as one coloured bar, each part as wide as it is long. */
const preview = computed(() => problems.value.size > 0
  ? []
  : slots.value
      .filter(slot => slot.starts_at && slot.ends_at)
      .map(slot => ({ ...slot, minutes: toMinutes(slot.ends_at) - toMinutes(slot.starts_at) })));

function toMinutes(time: string): number {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return hours * 60 + minutes;
}
function toClock(minutes: number): string {
  const safe = Math.min(minutes, 23 * 60 + 59);
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

/** The next slot follows the last one and is as long as the last lesson. */
function addSlot() {
  const last = slots.value.at(-1);
  const lesson = slots.value.findLast(slot => slot.kind === "lesson");
  const length = lesson
    ? Math.max(5, toMinutes(lesson.ends_at) - toMinutes(lesson.starts_at))
    : 40;
  const start = last
    ? toMinutes(last.ends_at)
    : 8 * 60;
  slots.value.push({
    key: nextKey++,
    id: null,
    name: t("schedule.day.lessonName", { number: slots.value.filter(slot => slot.kind === "lesson").length + 1 }),
    kind: "lesson",
    starts_at: toClock(start),
    ends_at: toClock(start + length),
  });
}

/** A common day of eight 40-minute lessons with two breaks, to adjust rather than type. */
function useStarter() {
  const parts: [SlotKind, number][] = [
    ["assembly", 20],
    ["lesson", 40],
    ["lesson", 40],
    ["lesson", 40],
    ["break", 30],
    ["lesson", 40],
    ["lesson", 40],
    ["lesson", 40],
    ["break", 40],
    ["lesson", 40],
    ["lesson", 40],
  ];
  let time = 7 * 60 + 40;
  let lesson = 0;
  slots.value = parts.map(([kind, length]) => {
    const slot: SlotDraft = {
      key: nextKey++,
      id: null,
      name: kind === "lesson"
        ? t("schedule.day.lessonName", { number: ++lesson })
        : t(`schedule.day.kinds.${kind}`),
      kind,
      starts_at: toClock(time),
      ends_at: toClock(time + length),
    };
    time += length;
    return slot;
  });
}

async function save() {
  if (!(await confirmSave())) return;
  const result = await run(() => $fetch<{ data: SchoolDay }>("/api/schedule/day", {
    method: "PUT",
    body: {
      institution_id: institution.id,
      weekdays: weekdays.value,
      slots: slots.value.map(({ key: _, ...slot }) => slot),
    },
  }));
  if (result) data.value = result;
}
</script>

<template>
  <div v-auto-animate>
    <SettingsSkeleton
      v-if="!data && !error"
      key="loading"
      :rows="6"
    />

    <AppLoadError
      v-else-if="error"
      key="error"
      :title="t('schedule.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <UForm
      v-else
      key="form"
      :state="slots"
      class="space-y-4"
      @submit="save"
    >
      <UPageCard
        :title="t('schedule.day.title')"
        :description="t('schedule.day.description')"
        variant="naked"
        orientation="horizontal"
      >
        <UButton
          type="submit"
          :label="t('common.save')"
          :loading="pending"
          :disabled="!changed || !ready"
          class="w-fit lg:ms-auto"
        />
      </UPageCard>

      <UPageCard
        variant="subtle"
        :ui="{ container: 'gap-y-6 p-5 sm:p-6' }"
      >
        <UFormField
          :label="t('schedule.day.weekdays')"
          required
        >
          <UCheckboxGroup
            v-model="checkedDays"
            :items="weekdayItems"
            orientation="horizontal"
            :ui="{ fieldset: 'flex-wrap gap-x-5 gap-y-2' }"
          />
        </UFormField>

        <AppEmpty
          v-if="slots.length === 0"
          icon="i-lucide-clock"
          :title="t('schedule.day.empty.title')"
          :description="t('schedule.day.empty.description')"
          :actions="[
            { label: t('schedule.day.useStarter'), icon: 'i-lucide-wand-sparkles', onClick: useStarter },
            { label: t('schedule.day.addSlot'), icon: 'i-lucide-plus', color: 'neutral', variant: 'outline', onClick: addSlot },
          ]"
        />

        <div
          v-else
          class="space-y-4"
        >
          <div
            v-if="preview.length > 0"
            class="hidden gap-1 md:flex"
            aria-hidden="true"
          >
            <span
              v-for="slot in preview"
              :key="slot.key"
              class="min-w-0 truncate rounded-md bg-tone px-1.5 py-2.5 text-center text-xs font-medium text-tone-strong"
              :style="{ ...slotKindStyle[slot.kind], flex: `${slot.minutes} 1 0%` }"
              :title="`${slot.name} · ${slot.minutes} min`"
            >{{ slot.name }}</span>
          </div>

          <ul
            v-auto-animate
            class="divide-y divide-default"
          >
            <li
              v-for="(slot, index) in slots"
              :key="slot.key"
              class="grid grid-cols-2 items-start gap-3 py-3 first:pt-0 md:grid-cols-[1fr_10rem_8rem_8rem_auto]"
            >
              <UInput
                v-model="slot.name"
                :placeholder="t('placeholders.periodName')"
                :maxlength="60"
                :aria-label="t('common.name')"
                class="col-span-2 w-full md:col-span-1"
              />

              <USelectMenu
                v-model="slot.kind"
                :items="kindItems"
                value-key="value"
                :aria-label="t('schedule.day.kind')"
                class="col-span-2 w-full md:col-span-1"
              />

              <FormTimePicker
                v-model="slot.starts_at"
                :aria-label="t('schedule.activity.startsAt')"
              />

              <FormTimePicker
                v-model="slot.ends_at"
                :aria-label="t('schedule.activity.endsAt')"
              />

              <UButton
                icon="i-lucide-trash-2"
                color="error"
                variant="ghost"
                :aria-label="t('schedule.day.removeSlot', { name: slot.name })"
                class="col-span-2 justify-self-end md:col-span-1"
                @click="slots.splice(index, 1)"
              />

              <p
                v-if="problems.has(index)"
                class="col-span-full text-sm text-error"
              >
                {{ t(`schedule.day.problems.${problems.get(index)}`) }}
              </p>
            </li>
          </ul>

          <UButton
            :label="t('schedule.day.addSlot')"
            icon="i-lucide-plus"
            color="neutral"
            variant="outline"
            :disabled="slots.length >= 24"
            @click="addSlot"
          />
        </div>
      </UPageCard>
    </UForm>
  </div>
</template>
