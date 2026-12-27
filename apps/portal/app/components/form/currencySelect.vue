<script lang="ts" setup>
// Nuxt UI has no currency list: a USelectMenu with flags that finds a currency by code, name or country.
const model = defineModel<string>({ required: true });
const { t, locale } = useI18n();

const term = ref<string>("");
const items = computed<PickerItem[]>(() => currencyItems(locale.value));
const found = computed<PickerItem[]>(() => findPickerItems(items.value, term.value));
</script>

<template>
  <USelectMenu
    v-model="model"
    v-model:search-term="term"
    :items="found"
    value-key="value"
    ignore-filter
    virtualize
    :icon="currencyFlag(model)"
    :placeholder="t('placeholders.choose')"
    :search-input="{ placeholder: t('placeholders.currencySearch') }"
    class="w-full"
  />
</template>
