<script lang="ts" setup>
// Nuxt UI's UInputTime works with Time objects and has no list to choose from; this adapter bridges "HH:MM" strings
// and adds one, as FormDatePicker does for dates.
import type { ListboxItem } from "@nuxt/ui";
import { parseTime } from "@internationalized/date";

const { required = false, disabled = false, ariaLabel } = defineProps<{
  required?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}>();

const model = defineModel<string>({ default: "" });

const { t, locale } = useI18n();
const inputTime = useTemplateRef("inputTime");
const open = ref<boolean>(false);

const known = computed<boolean>(() => /^\d{2}:\d{2}$/.test(model.value));
const value = computed({
  get: () => (known.value
    ? parseTime(model.value)
    : undefined),
  set: (time) => {
    model.value = time?.toString().slice(0, 5) ?? "";
  },
});

const two = (number: number) => String(number).padStart(2, "0");
const MINUTE_STEP = 5;

const hour = computed<string | undefined>({
  get: () => (known.value
    ? model.value.slice(0, 2)
    : undefined),
  set: (next) => {
    if (next) {
      model.value = `${next}:${known.value
        ? model.value.slice(3)
        : "00"}`;
    }
  },
});
const minute = computed<string | undefined>({
  get: () => (known.value
    ? model.value.slice(3)
    : undefined),
  set: (next) => {
    if (!next) return;
    model.value = `${hour.value ?? "08"}:${next}`;
    open.value = false;
  },
});

/** `8 AM` or `08`, as the reader's language writes hours. */
const hourItems = computed<ListboxItem[]>(() => {
  const format = new Intl.DateTimeFormat(locale.value, { hour: "numeric", timeZone: "UTC" });
  return Array.from({ length: 24 }, (_, index) => ({
    label: format.format(new Date(Date.UTC(2000, 0, 1, index))),
    value: two(index),
  }));
});
/** Every five minutes, and the chosen minute when it lies between them. */
const minuteItems = computed<ListboxItem[]>(() => {
  const steps = Array.from({ length: 60 / MINUTE_STEP }, (_, index) => two(index * MINUTE_STEP));
  return [
    ...new Set(minute.value
      ? [...steps, minute.value]
      : steps),
  ].sort().map(item => ({ label: item, value: item }));
});

const lists = useTemplateRef<HTMLElement>("lists");
watch(open, async (isOpen) => {
  if (!isOpen) return;
  await nextTick();
  // School starts in the morning: without a time yet, the list opens there and not at midnight.
  for (const list of lists.value?.querySelectorAll("[role=listbox]") ?? []) {
    const options = list.querySelectorAll<HTMLElement>("[role=option]");
    const target = list.querySelector<HTMLElement>("[role=option][data-state=checked]")
      ?? (options.length === 24
        ? options[7]
        : null);
    target?.scrollIntoView({ block: "center" });
  }
}, { flush: "post" });
</script>

<template>
  <UInputTime
    ref="inputTime"
    v-model="value"
    :locale="locale"
    granularity="minute"
    :required="required"
    :disabled="disabled"
    :aria-label="ariaLabel"
    class="w-full"
  >
    <template #trailing>
      <UPopover
        v-model:open="open"
        :content="{ align: 'end' }"
      >
        <UButton
          color="neutral"
          variant="link"
          size="sm"
          icon="i-lucide-clock"
          :disabled="disabled"
          :aria-label="ariaLabel ? `${t('common.pickTime')}: ${ariaLabel}` : t('common.pickTime')"
          class="px-0"
        />

        <template #content>
          <div
            ref="lists"
            class="flex divide-x divide-default"
          >
            <UListbox
              v-model="hour"
              :items="hourItems"
              value-key="value"
              size="sm"
              :aria-label="t('common.hour')"
              class="w-24 ring-0"
              :ui="{ content: 'max-h-56' }"
            />

            <UListbox
              v-model="minute"
              :items="minuteItems"
              value-key="value"
              size="sm"
              :aria-label="t('common.minute')"
              class="w-20 ring-0"
              :ui="{ content: 'max-h-56' }"
            />
          </div>
        </template>
      </UPopover>
    </template>
  </UInputTime>
</template>
