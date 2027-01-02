<script lang="ts" setup>
import type { AcademicYear, AcademicYearListResponse } from "@athena/contracts";

const { t } = useI18n();
const { current } = useCurrentInstitution();
const { can } = usePermissions();

const canManage = computed<boolean>(() => can("academics.manage"));
const formOpen = ref<boolean>(false);
const editing = ref<AcademicYear | null>(null);
const addTerm = ref<boolean>(false);

const { data, status, error, refresh } = useCachedFetch<AcademicYearListResponse>("/api/academics/years", {
  key: () => `academic-years-${current.value?.id}`,
  query: {
    institution_id: computed(() => current.value?.id),
  },
});

const years = computed<AcademicYear[]>(() => data.value?.data ?? []);
const loading = computed<boolean>(() => status.value === "pending" && !data.value);

function openForm(year: AcademicYear | null, withNewTerm = false) {
  editing.value = year;
  addTerm.value = withNewTerm;
  formOpen.value = true;
}

/** Activating a year closes the previous one, so reload rather than patch locally. */
function onUpdated(year: AcademicYear) {
  if (year.status === "active" || !data.value) {
    void refresh();
    return;
  }
  data.value = {
    ...data.value,
    data: data.value.data.map(item => (item.id === year.id
      ? year
      : item)),
  };
}
</script>

<template>
  <div class="space-y-4">
    <UPageCard
      :title="t('academics.years.title')"
      :description="t('academics.years.description')"
      variant="naked"
      orientation="horizontal"
    >
      <div class="flex flex-wrap gap-2 lg:ms-auto">
        <SetupImportButton list="years" />

        <UButton
          v-if="canManage && years.length > 0"
          :label="t('academics.years.add')"
          icon="i-lucide-plus"
          @click="openForm(null)"
        />
      </div>
    </UPageCard>

    <div
      v-auto-animate
      class="space-y-4"
    >
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="3"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('academics.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="years.length === 0"
        key="empty"
        icon="i-lucide-calendar-range"
        :title="t('academics.years.empty.title')"
        :description="t('academics.years.empty.description')"
        :actions="canManage ? [{ label: t('academics.years.add'), icon: 'i-lucide-plus', onClick: () => openForm(null) }] : []"
        class="surface py-14"
      />

      <template v-else>
        <AcademicsYearCard
          v-for="(year, index) in years"
          :key="year.id"
          :year="year"
          :next="years[index - 1] ?? null"
          :can-manage="canManage"
          @updated="onUpdated"
          @deleted="refresh()"
          @edit="withNewTerm => openForm(year, withNewTerm)"
        />
      </template>
    </div>

    <AcademicsYearForm
      v-if="canManage && current"
      v-model:open="formOpen"
      :institution="current"
      :year="editing"
      :years="years"
      :add-term="addTerm"
      @saved="refresh()"
    />
  </div>
</template>
