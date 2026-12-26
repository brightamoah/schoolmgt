<script lang="ts" setup>
// Nuxt UI provides UInputDate, UPopover, and UCalendar; this thin adapter bridges ISO YYYY-MM-DD strings with @internationalized/date CalendarDate values.
import type { CalendarDate } from "@internationalized/date";
import { parseDate } from "@internationalized/date";

const {
  min,
  max,
  required = false,
  disabled = false,
  clearable = false,
  ariaLabel,
  size = "md",
} = defineProps<{
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  clearable?: boolean;
  ariaLabel?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
}>();

const model = defineModel<string>({ default: "" });

const { t } = useI18n();
const inputDate = useTemplateRef("inputDate");
const popoverOpen = ref<boolean>(false);

function toCalendarDate(value?: string): CalendarDate | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return undefined;
  }
  try {
    return parseDate(value);
  }
  catch {
    return undefined;
  }
}

const dateValue = shallowRef<CalendarDate | undefined>(toCalendarDate(model.value));

watch(model, (next) => {
  const current = dateValue.value?.toString() ?? "";
  if (next !== current) {
    dateValue.value = toCalendarDate(next);
  }
});

watch(dateValue, (next) => {
  const iso = next?.toString() ?? "";
  if (iso !== model.value) {
    model.value = iso;
  }
});

const calendarValue = computed<CalendarDate | undefined>({
  get: () => dateValue.value,
  set: (value) => {
    dateValue.value = value;
    popoverOpen.value = false;
  },
});

const minDate = computed<CalendarDate | undefined>(() => toCalendarDate(min));
const maxDate = computed<CalendarDate | undefined>(() => toCalendarDate(max));

function clearDate() {
  dateValue.value = undefined;
  model.value = "";
}
</script>

<template>
  <UInputDate
    ref="inputDate"
    v-model="dateValue"
    :min-value="minDate"
    :max-value="maxDate"
    :required="required"
    :disabled="disabled"
    :size="size"
    :aria-label="ariaLabel"
    class="w-full"
  >
    <template #trailing>
      <div class="flex items-center gap-0.5">
        <UButton
          v-if="clearable && model && !disabled"
          color="neutral"
          variant="link"
          size="xs"
          icon="i-lucide-x"
          :aria-label="t('common.clearDate')"
          class="px-0.5"
          @click="clearDate"
        />

        <UPopover
          v-model:open="popoverOpen"
          :reference="inputDate?.inputsRef?.[0]?.$el"
        >
          <UButton
            color="neutral"
            variant="link"
            size="sm"
            icon="i-lucide-calendar-days"
            :disabled="disabled"
            :aria-label="t('common.pickDate')"
            class="px-0"
          />

          <template #content>
            <UCalendar
              v-model="calendarValue"
              :min-value="minDate"
              :max-value="maxDate"
              class="p-2"
            />
          </template>
        </UPopover>
      </div>
    </template>
  </UInputDate>
</template>
