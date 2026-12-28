<script lang="ts" setup>
import type {
  AcademicYearListResponse,
  AudienceScope,
  ClassGroup,
  EducationLevel,
  Institution,
  LearnerAudienceInput,
  LearnerListResponse,
} from "@athena/contracts";
import type { RadioGroupItem, SelectMenuItem } from "@nuxt/ui";

/** Who a bulk job is for: the whole school, some levels, some classes or chosen learners. */
const { institution, known = [] } = defineProps<{
  institution: Institution;
  /** Names of learners chosen before this opened. */
  known?: { id: string; name: string }[];
}>();

const audience = defineModel<LearnerAudienceInput>({ required: true });

const { t } = useI18n();
const terms = useAcademicTerms();

const setup = {
  method: "GET",
  lazy: true,
  getCachedData: getCachedFetchData,
} as const;
const query = { institution_id: institution.id };
const { data: yearData } = useFetch<AcademicYearListResponse>("/api/academics/years", {
  ...setup,
  key: () => `academic-years-${institution.id}`,
  query,
});
const { data: levelData } = useFetch<{ data: EducationLevel[] }>("/api/academics/levels", {
  ...setup,
  key: () => `academic-levels-${institution.id}`,
  query,
});
const { data: classData } = useFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
  ...setup,
  key: () => `academic-classes-${institution.id}-all`,
  query,
});

const scopeItems = computed<RadioGroupItem[]>(() => [
  {
    label: t("audience.school"),
    value: "school",
  },
  { label: terms.value.levels, value: "levels" },
  { label: terms.value.classes, value: "classes" },
  {
    label: t("audience.learners"),
    value: "learners",
  },
]);
const residencyItems = computed<SelectMenuItem[]>(() => (["all", "day", "boarding"] as const).map(value => ({
  label: t(`fees.audiences.${value}`),
  value,
})));

const found = ref<{ id: string; name: string }[]>([]);
const names = reactive(new Map<string, string>());
const photos = new Map<string, string | undefined>();
function learnerItem(id: string): SelectMenuItem {
  const name = names.get(id) ?? "–";
  return {
    label: name,
    value: id,
    avatar: personAvatar(id, name, photos.get(id)),
  };
}
watch(() => known, (items) => {
  for (const item of items) names.set(item.id, item.name);
}, { immediate: true });

const search = ref<string>("");
const term = useDebounced(search);
const searching = ref<boolean>(false);
let request = 0;
async function find() {
  const current = ++request;
  searching.value = true;
  const result = await $fetch<LearnerListResponse>("/api/learners", {
    query: {
      institution_id: institution.id,
      status: "active",
      search: term.value.trim() || undefined,
      page_size: 20,
    },
  }).catch(() => null);
  // A slower earlier search must not replace a later one.
  if (current !== request) return;
  found.value = (result?.data ?? []).map(item => ({
    id: item.id,
    name: `${learnerFullName(item)} · ${item.admission_number}`,
  }));
  for (const item of result?.data ?? []) photos.set(item.id, learnerPhotoUrl(item.id, item.photo_version));
  for (const item of found.value) names.set(item.id, item.name);
  searching.value = false;
}
watch([
  term,
  () => audience.value.scope,
], ([, scope]) => {
  if (scope === "learners") void find();
}, { immediate: true });

const items = computed<SelectMenuItem[]>(() => {
  if (audience.value.scope === "levels") {
    return (levelData.value?.data ?? [])
      .filter(level => level.is_active)
      .map(level => ({ label: level.name, value: level.id }));
  }
  if (audience.value.scope === "classes") {
    const years = yearData.value?.data ?? [];
    const year = years.find(item => item.status === "active") ?? years[0];
    return (classData.value?.data ?? [])
      .filter(item => item.academic_year_id === year?.id && item.status === "active")
      .map(item => ({ label: item.name, value: item.id }));
  }
  const chosen = audience.value.ids ?? [];
  return [
    ...chosen.map(learnerItem),
    // While searching, only what was found and what is chosen already.
    ...found.value.filter(item => !chosen.includes(item.id)).map(item => learnerItem(item.id)),
  ];
});
const label = computed<string>(() => ({
  school: "",
  levels: terms.value.levels,
  classes: terms.value.classes,
  learners: t("audience.learners"),
})[audience.value.scope]);

function setScope(scope: AudienceScope) {
  audience.value = {
    ...audience.value,
    scope,
    ids: [],
    excluded_ids: [],
  };
}
</script>

<template>
  <div class="@container space-y-4">
    <URadioGroup
      :model-value="audience.scope"
      :items="scopeItems"
      :legend="t('audience.title')"
      orientation="horizontal"
      variant="card"
      size="sm"
      :ui="{ fieldset: 'grid grid-cols-2 gap-2 @xl:grid-cols-4' }"
      @update:model-value="setScope($event as AudienceScope)"
    />

    <div
      v-auto-animate
      class="grid gap-4 @xl:grid-cols-2"
    >
      <UFormField
        v-if="audience.scope !== 'school'"
        :key="audience.scope"
        :label="label"
        name="audience"
        required
      >
        <USelectMenu
          v-if="audience.scope === 'learners'"
          v-model:search-term="search"
          :model-value="audience.ids"
          :items="items"
          value-key="value"
          multiple
          ignore-filter
          :loading="searching"
          :placeholder="t('audience.searchLearners')"
          :search-input="{ placeholder: t('fees.searchLearner') }"
          class="w-full"
          @update:model-value="audience = { ...audience, ids: $event as string[] }"
        />

        <USelectMenu
          v-else
          :model-value="audience.ids"
          :items="items"
          value-key="value"
          multiple
          :placeholder="t('placeholders.choose')"
          class="w-full"
          @update:model-value="audience = { ...audience, ids: $event as string[] }"
        />
      </UFormField>

      <UFormField
        v-if="institution.boarding && institution.boarding !== 'day' && audience.scope !== 'learners'"
        :label="t('audience.residency')"
        name="residency"
      >
        <USelectMenu
          :model-value="audience.residency ?? 'all'"
          :items="residencyItems"
          value-key="value"
          class="w-full"
          @update:model-value="audience = { ...audience, residency: $event as LearnerAudienceInput['residency'] }"
        />
      </UFormField>
    </div>
  </div>
</template>
