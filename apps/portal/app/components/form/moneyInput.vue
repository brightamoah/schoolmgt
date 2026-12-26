<script lang="ts" setup>
// Amount field bound to minor units (pesewas, cents). Nuxt UI has no money input; this adapts UInputNumber.
const { currency, min = 0 } = defineProps<{
  currency: string;
  /** In minor units. */
  min?: number;
}>();

const amount = defineModel<number | null>({ default: null });

const major = computed<number | null>({
  get: () => amount.value === null
    ? null
    : fromMinorUnits(amount.value, currency),
  set: (value) => {
    amount.value = value === null || value === undefined || Number.isNaN(value)
      ? null
      : toMinorUnits(value, currency);
  },
});

const format = computed<Intl.NumberFormatOptions>(() => ({
  style: "currency",
  currency,
  maximumFractionDigits: currencyDigits(currency),
}));
</script>

<template>
  <UInputNumber
    v-model="major"
    placeholder="0.00"
    :min="fromMinorUnits(min, currency)"
    :step="1 / 10 ** currencyDigits(currency)"
    :step-snapping="false"
    :format-options="format"
    :increment="false"
    :decrement="false"
    class="w-full"
  />
</template>
