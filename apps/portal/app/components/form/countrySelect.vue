<script lang="ts" setup>
// Nuxt UI has no country list: a USelectMenu with flags that finds a country by name or by its code.
const model = defineModel<string>({ default: "" });
const open = ref<boolean>(false);
const { t, locale } = useI18n();

const term = ref<string>("");
const items = computed<PickerItem[]>(() => countryItems(locale.value));
const found = computed<PickerItem[]>(() => {
  const code = model.value.toUpperCase();
  // A code that is not in the list keeps showing.
  const all = code && !countryCodes.includes(code)
    ? [
        {
          label: code,
          value: code,
          icon: countryFlag(code),
          keywords: "",
        },
        ...items.value,
      ]
    : items.value;
  return findPickerItems(all, term.value);
});
const selected = computed<string | undefined>({
  get: () => model.value.toUpperCase() || undefined,
  set: (value) => {
    model.value = value ?? "";
  },
});
/** Any two letters can be entered, in case a country is missing. */
const canEnter = computed<boolean>(() => /^[a-z]{2}$/i.test(term.value.trim()));

function enter(value: string) {
  open.value = false;
  model.value = value.trim().toUpperCase();
}
</script>

<template>
  <USelectMenu
    v-model="selected"
    v-model:search-term="term"
    v-model:open="open"
    :items="found"
    value-key="value"
    ignore-filter
    virtualize
    clear
    :icon="model ? countryFlag(model) : 'i-lucide-globe'"
    :placeholder="t('placeholders.countryChoose')"
    :search-input="{ placeholder: t('placeholders.countrySearch') }"
    :create-item="canEnter && { when: 'empty' }"
    class="w-full"
    @create="enter"
  >
    <template #create-item-label="{ item }">
      {{ t("common.useValue", { value: String(item).toUpperCase() }) }}
    </template>
  </USelectMenu>
</template>
