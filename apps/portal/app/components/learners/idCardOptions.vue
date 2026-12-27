<script lang="ts" setup>
const { t } = useI18n();
const options = useIdCardOptions();

const layoutItems = computed(() => (["landscape", "portrait"] as const).map(value => ({
  label: t(`learners.idCard.layouts.${value}`),
  value,
})));
const switches = [
  "back",
  "birthDate",
  "house",
  "contact",
] as const;
</script>

<template>
  <div class="space-y-4">
    <URadioGroup
      v-model="options.layout"
      :items="layoutItems"
      :legend="t('learners.idCard.layout')"
      orientation="horizontal"
    />

    <USwitch
      v-for="key in switches"
      :key="key"
      v-model="options[key]"
      :label="t(`learners.idCard.show.${key}`)"
    />
  </div>
</template>
