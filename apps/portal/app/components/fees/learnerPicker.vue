<script lang="ts" setup>
import type { DeviceBalance } from "~/composables/useOffline";

const { institutionId } = defineProps<{ institutionId: string }>();

const learnerId = defineModel<string | undefined>();

const { t } = useI18n();
const { online, newLearners, balances } = useOffline();

const { items: atSchool, search, loading, refresh } = useLearnerChoices({
  institutionId: () => institutionId,
});

/** Without internet: everybody whose balance is on this device. Always: learners only this device knows. */
const onDevice = shallowRef<DeviceBalance[]>([]);
onMounted(() => {
  watch([online, newLearners], async ([connected], [wasConnected]) => {
    onDevice.value = await balances(institutionId);
    if (connected && wasConnected === false) void refresh();
  }, { immediate: true });
});
const items = computed<LearnerChoice[]>(() => {
  const fresh = new Set(newLearners.value.map(change => change.target));
  const own = onDevice.value
    .filter(learner => (!online.value || fresh.has(learner.id)) && matchesSearch([learner.name, learner.admission_number], search.value))
    .map(learner => ({
      label: [learner.name, learner.admission_number].filter(Boolean).join(" · "),
      value: learner.id,
      avatar: personAvatar(learner.id, learner.name),
    }));
  return online.value
    ? [
        ...own,
        ...atSchool.value,
      ]
    : own;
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
    :loading="online && loading"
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
