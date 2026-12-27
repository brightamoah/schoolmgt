<script lang="ts" setup>
import type { IdCardPage, LearnerAudienceInput } from "@athena/contracts";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth", "permission"],
  permission: "learners.view",
  pageTitle: "learners.idCard.pageTitle",
  pageDescription: "learners.idCard.description",
  pageWidth: "xl",
});

const { t } = useI18n();
const localePath = useLocalePath();
const { current, loading, error, refresh: refreshSchools } = useCurrentInstitution();
const options = useIdCardOptions();

const audience = ref<LearnerAudienceInput>({ scope: "school", ids: [], residency: "all" });
const ready = computed<boolean>(() => audience.value.scope === "school" || (audience.value.ids?.length ?? 0) > 0);
const query = computed(() => ({
  scope: audience.value.scope,
  ids: audience.value.ids?.join(",") || undefined,
  residency: audience.value.residency,
}));

const { data, status, error: cardsError, execute, clear } = useFetch<{ data: IdCardPage }>("/api/learners/cards", {
  method: "GET",
  key: () => `id-cards-${current.value?.id}`,
  query: computed(() => ({ institution_id: current.value?.id, ...query.value })),
  lazy: true,
  immediate: false,
  watch: false,
});
watch([
  () => current.value?.id,
  query,
], ([id]) => {
  if (id && ready.value) void execute();
  else clear();
}, { immediate: true });

const cards = computed<IdCardPage | null>(() => data.value?.data ?? null);
const sample = computed(() => cards.value?.learners.find(item => item.photo_version) ?? cards.value?.learners[0] ?? null);

const printLink = computed(() => localePath({
  path: "/id-cards",
  query: { school: current.value?.id, ...query.value },
}));
</script>

<template>
  <div class="space-y-6">
    <LearnersSectionTabs />

    <SettingsSkeleton
      v-if="loading"
      :rows="4"
    />

    <AppLoadError
      v-else-if="error"
      :title="t('learners.loadError')"
      :error="error"
      @retry="refreshSchools()"
    />

    <UEmpty
      v-else-if="!current"
      variant="naked"
      :title="t('academics.noSchool.title')"
      :description="t('academics.noSchool.description')"
      class="surface py-16"
    />

    <div
      v-else
      class="grid items-start gap-6 lg:grid-cols-2"
    >
      <section class="surface space-y-6 p-5 sm:p-6">
        <LearnersAudiencePicker
          :key="current.id"
          v-model="audience"
          :institution="current"
        />

        <USeparator />

        <LearnersIdCardOptions />
      </section>

      <section class="surface space-y-5 p-5 sm:p-6">
        <div class="space-y-1">
          <h2 class="text-base font-semibold text-highlighted">
            {{ t("learners.idCard.preview") }}
          </h2>

          <p
            v-if="cards"
            class="text-sm text-muted"
          >
            {{ t("learners.idCard.count", { count: cards.total }, cards.total) }}
          </p>
        </div>

        <USkeleton
          v-if="ready && (status === 'pending' || status === 'idle') && !cards"
          class="h-52 w-full"
        />

        <AppLoadError
          v-else-if="cardsError"
          :title="t('learners.loadError')"
          :error="cardsError"
          @retry="execute()"
        />

        <template v-else-if="sample">
          <div class="overflow-x-auto">
            <LearnersIdCard
              :key="sample.id"
              :learner="sample"
              :institution="current"
              :options="options"
              :valid-until="cards?.valid_until"
              stacked
            />
          </div>

          <UAlert
            v-if="cards && cards.without_photo > 0"
            color="warning"
            variant="subtle"
            icon="i-lucide-image-off"
            :title="t('learners.idCard.noPhoto', { count: cards.without_photo }, cards.without_photo)"
            :description="t('learners.idCard.noPhotoHint')"
          />

          <div class="flex justify-end">
            <UButton
              :to="printLink"
              target="_blank"
              :label="t('learners.idCard.open')"
              icon="i-lucide-printer"
            />
          </div>
        </template>

        <UEmpty
          v-else
          variant="naked"
          :title="t(ready ? 'learners.idCard.empty' : 'learners.idCard.choose')"
          class="py-10"
        />
      </section>
    </div>
  </div>
</template>
