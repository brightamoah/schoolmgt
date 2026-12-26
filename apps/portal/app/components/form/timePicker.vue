<script lang="ts" setup>
// Nuxt UI's UInputTime works with Time objects; this thin adapter bridges "HH:MM" strings.
import { parseTime } from "@internationalized/date";

const { required = false, disabled = false, ariaLabel } = defineProps<{
  required?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}>();

const model = defineModel<string>({ default: "" });

const { locale } = useI18n();

const value = computed({
  get: () => (/^\d{2}:\d{2}$/.test(model.value)
    ? parseTime(model.value)
    : undefined),
  set: (time) => {
    model.value = time?.toString().slice(0, 5) ?? "";
  },
});
</script>

<template>
  <UInputTime
    v-model="value"
    :locale="locale"
    granularity="minute"
    :required="required"
    :disabled="disabled"
    :aria-label="ariaLabel"
    class="w-full"
  />
</template>
