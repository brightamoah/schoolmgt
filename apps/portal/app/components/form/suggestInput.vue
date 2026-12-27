<script lang="ts" setup>
// Nuxt UI has no field that both suggests and accepts free text with our "Use …" wording and length limit.
const { suggestions, maxlength = 80, placeholder = "" } = defineProps<{
  suggestions: string[];
  maxlength?: number;
  placeholder?: string;
}>();

const model = defineModel<string>({ default: "" });
const open = ref<boolean>(false);
const { t } = useI18n();

const items = computed<string[]>(() => mergeSuggestions([], [
  ...suggestions,
  ...(model.value
    ? [
        model.value,
      ]
    : []),
]));
const selected = computed<string | undefined>({
  get: () => items.value.find(item => plainText(item) === plainText(model.value)) ?? undefined,
  set: (value) => {
    model.value = value ?? "";
  },
});

function enter(value: string) {
  open.value = false;
  model.value = value.trim().slice(0, maxlength);
}
</script>

<template>
  <UInput
    v-if="suggestions.length === 0"
    v-model="model"
    :placeholder="placeholder"
    :maxlength="maxlength"
    class="w-full"
  />

  <USelectMenu
    v-else
    v-model="selected"
    v-model:open="open"
    :items="items"
    :placeholder="placeholder"
    :search-input="{ placeholder: t('placeholders.chooseOrType'), maxlength }"
    :create-item="{ when: 'always', position: 'bottom' }"
    clear
    class="w-full"
    @create="enter"
  >
    <template #create-item-label="{ item }">
      {{ t("common.useValue", { value: item }) }}
    </template>
  </USelectMenu>
</template>
