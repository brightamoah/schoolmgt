<script lang="ts" setup>
import type { LearnerListItem, LearnerListResponse } from "@athena/contracts";
import type { AvatarProps, SelectMenuItem } from "@nuxt/ui";

const { institutionId } = defineProps<{ institutionId: string }>();

const learnerId = defineModel<string | undefined>();

const { t } = useI18n();

const term = ref<string>("");
const found = ref<LearnerListItem[]>([]);
const searching = ref<boolean>(false);
let timer: ReturnType<typeof setTimeout> | undefined;
let request = 0;

async function search() {
  const current = ++request;
  searching.value = true;
  try {
    const result = await $fetch<LearnerListResponse>("/api/learners", {
      query: { institution_id: institutionId, search: term.value.trim() || undefined, page_size: 20 },
    });
    // A slower earlier search must not replace a later one.
    if (current === request) found.value = result.data;
  }
  catch {
    if (current === request) found.value = [];
  }
  finally {
    if (current === request) searching.value = false;
  }
}

watch(term, () => {
  clearTimeout(timer);
  timer = setTimeout(() => void search(), 300);
});
onMounted(() => void search());
onBeforeUnmount(() => clearTimeout(timer));

const items = computed<SelectMenuItem[]>(() => found.value.map(item => ({
  label: `${learnerFullName(item)} · ${item.admission_number}`,
  value: item.id,
  avatar: personAvatar(item.id, learnerFullName(item), learnerPhotoUrl(item.id, item.photo_version)),
})));
/** Kept after a new search no longer finds the chosen learner. */
const avatar = shallowRef<AvatarProps | undefined>();
watch([learnerId, items], ([id]) => {
  avatar.value = id
    ? chosenAvatar(items.value, id) ?? avatar.value
    : undefined;
});
</script>

<template>
  <USelectMenu
    v-model="learnerId"
    v-model:search-term="term"
    :items="items"
    :avatar="avatar"
    value-key="value"
    ignore-filter
    :loading="searching"
    :placeholder="t('fees.pickLearner')"
    :search-input="{ placeholder: t('fees.searchLearner') }"
    class="w-full"
  />
</template>
