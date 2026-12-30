<script lang="ts" setup>
const { institutionId } = defineProps<{ institutionId: string }>();

const learnerId = defineModel<string | undefined>();

const { t } = useI18n();

const { items, search, loading } = useLearnerChoices({
  institutionId: () => institutionId,
});
/** Kept after a new search no longer finds the chosen learner; the menu would show their ID otherwise. */
const chosen = shallowRef<LearnerChoice | undefined>();
watch([learnerId, items], ([id]) => {
  chosen.value = id
    ? items.value.find(item => item.value === id) ?? (chosen.value?.value === id
      ? chosen.value
      : undefined)
    : undefined;
}, { immediate: true });
</script>

<template>
  <USelectMenu
    v-model="learnerId"
    v-model:search-term="search"
    :items="items"
    :avatar="chosen?.avatar"
    value-key="value"
    ignore-filter
    virtualize
    :loading="loading"
    :placeholder="t('fees.pickLearner')"
    :search-input="{ placeholder: t('fees.searchLearner') }"
    class="w-full"
  >
    <template
      v-if="chosen"
      #default
    >
      <span class="truncate">{{ chosen.label }}</span>
    </template>
  </USelectMenu>
</template>
