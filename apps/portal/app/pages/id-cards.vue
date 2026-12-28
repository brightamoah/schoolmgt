<script lang="ts" setup>
import type { IdCardPage } from "@athena/contracts";
import { ID_CARD_PAGE_SIZE } from "@athena/contracts";

/** Student ID cards to print, for the learners in the address (`school`, `scope`, `ids`, `residency`). */
definePageMeta({
  layout: "document",
  middleware: ["auth", "permission"],
  permission: "learners.view",
  pageTitle: "learners.idCard.pageTitle",
});

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const { institutions, current } = useCurrentInstitution();
const options = useIdCardOptions();

function param(name: string): string | undefined {
  const value = route.query[name];
  return typeof value === "string" && value
    ? value
    : undefined;
}
const schoolId = computed<string | undefined>(() => param("school") ?? current.value?.id);
const institution = computed(() => institutions.value.find(item => item.id === schoolId.value) ?? null);
const page = computed<number>({
  get: () => Math.max(1, Number(param("page")) || 1),
  set: value => void router.replace({
    query: { ...route.query, page: value },
  }),
});

const { data, status, error, refresh } = useFetch<{ data: IdCardPage }>("/api/learners/cards", {
  method: "GET",
  key: () => `id-cards-print-${schoolId.value}-${route.fullPath}`,
  query: computed(() => ({
    institution_id: schoolId.value,
    scope: param("scope") ?? "school",
    ids: param("ids"),
    residency: param("residency"),
    page: page.value,
  })),
  lazy: true,
  immediate: Boolean(schoolId.value),
});
useWhenSchoolKnown(schoolId, [refresh]);
const cards = computed<IdCardPage | null>(() => data.value?.data ?? null);
const loading = computed<boolean>(() => (status.value === "pending" || status.value === "idle") && !cards.value);

/** The end of the academic year until someone chooses another day. */
const pickedDate = ref<string | null>(null);
const validUntil = computed<string>({
  get: () => pickedDate.value ?? cards.value?.valid_until ?? "",
  set: (value) => {
    pickedDate.value = value;
  },
});

useHead({
  style: [
    {
      key: "id-card-paper",
      innerHTML: "@page { size: A4; margin: 10mm; }",
      tagPriority: "low",
    },
  ],
});

/** Photos must be there before the print window opens. */
const preparing = ref<boolean>(false);
async function print() {
  preparing.value = true;
  await Promise.allSettled([...document.images].map(image => image.decode()));
  preparing.value = false;
  window.print();
}
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6 print:max-w-none">
    <div class="flex flex-wrap items-end justify-between gap-3 print:hidden">
      <div>
        <h1 class="text-lg font-semibold tracking-tight text-highlighted">
          {{ t("learners.idCard.pageTitle") }}
        </h1>

        <p class="text-sm text-muted">
          {{ t("learners.idCard.printHint") }}
        </p>
      </div>

      <div class="flex flex-wrap items-end gap-2">
        <UFormField :label="t('learners.idCard.validUntil')">
          <FormDatePicker
            v-model="validUntil"
            clearable
            :aria-label="t('learners.idCard.validUntil')"
            class="w-48"
          />
        </UFormField>

        <UPopover :content="{ align: 'end' }">
          <UButton
            :label="t('learners.idCard.design')"
            icon="i-lucide-sliders-horizontal"
            color="neutral"
            variant="outline"
          />

          <template #content>
            <LearnersIdCardOptions class="w-72 max-w-[calc(100vw-2rem)] p-4" />
          </template>
        </UPopover>

        <UButton
          :label="t('fees.export.print')"
          icon="i-lucide-printer"
          :loading="preparing"
          :disabled="!cards || cards.learners.length === 0"
          @click="print"
        />
      </div>
    </div>

    <SettingsSkeleton
      v-if="loading"
      :rows="6"
    />

    <AppLoadError
      v-else-if="error"
      :title="t('learners.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <AppEmpty
      v-else-if="!cards || cards.learners.length === 0 || !institution"
      icon="i-lucide-id-card"
      :title="t('learners.idCard.empty')"
      class="surface py-16"
    />

    <template v-else>
      <div
        v-if="cards.total > ID_CARD_PAGE_SIZE"
        class="flex flex-wrap items-center justify-between gap-3 print:hidden"
      >
        <p class="text-sm text-muted">
          {{ t("learners.idCard.batches", { total: cards.total, size: ID_CARD_PAGE_SIZE }) }}
        </p>

        <UPagination
          v-model:page="page"
          :total="cards.total"
          :items-per-page="ID_CARD_PAGE_SIZE"
        />
      </div>

      <div class="overflow-x-auto pb-2 print:overflow-visible print:pb-0">
        <div class="id-card-sheet">
          <LearnersIdCard
            v-for="learner in cards.learners"
            :key="learner.id"
            :learner="learner"
            :institution="institution"
            :options="options"
            :valid-until="validUntil || null"
          />
        </div>
      </div>
    </template>
  </div>
</template>
