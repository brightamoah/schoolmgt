<script lang="ts" setup>
import type { AssessmentSetup, EducationLevel, GradingPreset, GradingScheme } from "@athena/contracts";
import type { DropdownMenuItem } from "@nuxt/ui";
import { GRADING_PRESET_KEYS } from "@athena/contracts";

definePageMeta({
  middleware: ["auth", "permission"],
  permission: "assessment.manage",
});

const { t } = useI18n();
const { current, loading: schoolLoading } = useCurrentInstitution();
const confirm = useConfirm();
const { run } = useApiAction();
const institutionId = computed<string | undefined>(() => current.value?.id);

const { data, status, error, refresh } = useFetch<{ data: AssessmentSetup }>("/api/assessment/setup", {
  method: "GET",
  key: () => `assessment-setup-${institutionId.value}`,
  query: { institution_id: institutionId },
  lazy: true,
  immediate: Boolean(institutionId.value),
  getCachedData: getCachedFetchData,
});
const { data: levelData, refresh: loadLevels } = useFetch<{ data: EducationLevel[] }>("/api/academics/levels", {
  method: "GET",
  key: () => `academic-levels-${institutionId.value}`,
  query: { institution_id: institutionId },
  lazy: true,
  immediate: Boolean(institutionId.value),
  getCachedData: getCachedFetchData,
});

useWhenSchoolKnown(institutionId, [refresh, loadLevels]);

const setup = computed<AssessmentSetup | null>(() => data.value?.data ?? null);
const levels = computed<EducationLevel[]>(() =>
  [
    ...(levelData.value?.data ?? []),
  ].sort((a, b) => a.sequence - b.sequence));
const loading = computed<boolean>(() =>
  schoolLoading.value || ((status.value === "pending" || (Boolean(institutionId.value) && status.value === "idle")) && !data.value));

/** The school's own scheme comes first. */
const activeSchemes = computed<GradingScheme[]>(() => {
  const first = setup.value?.default_scheme_id;
  return (setup.value?.schemes ?? [])
    .filter(scheme => scheme.status === "active")
    .sort((a, b) => Number(b.id === first) - Number(a.id === first));
});
const retiredCount = computed<number>(() => setup.value?.schemes.filter(scheme => scheme.status === "retired").length ?? 0);

function levelNames(schemeId: string): string[] {
  const ids = new Set(setup.value?.level_schemes.filter(link => link.scheme_id === schemeId).map(link => link.level_id));
  return levels.value.filter(level => ids.has(level.id)).map(level => level.name);
}

const viewing = ref<GradingScheme | null>(null);
const detailsOpen = ref<boolean>(false);
function showDetails(scheme: GradingScheme) {
  viewing.value = scheme;
  detailsOpen.value = true;
}

const formOpen = ref<boolean>(false);
const editing = ref<GradingScheme | null>(null);
const preset = ref<GradingPreset>("custom");

function openCreate(value: GradingPreset) {
  editing.value = null;
  preset.value = value;
  formOpen.value = true;
}

function openEdit(scheme: GradingScheme) {
  editing.value = scheme;
  formOpen.value = true;
}

const addItems = computed<DropdownMenuItem[][]>(() => [
  GRADING_PRESET_KEYS.map(key => ({
    label: t(`assessment.presets.${key}.label`),
    description: t(`assessment.presets.${key}.description`),
    onSelect: () => openCreate(key),
  })),
  [
    {
      label: t("assessment.presets.custom.label"),
      icon: "i-lucide-pencil-ruler",
      onSelect: () => openCreate("custom"),
    },
  ],
]);

function onSaved(value: AssessmentSetup) {
  data.value = { data: value };
}

async function remove(scheme: GradingScheme) {
  const ok = await confirm({
    type: "delete",
    title: t("assessment.settings.schemes.deleteTitle"),
    description: t("assessment.settings.schemes.deleteDescription", { name: scheme.name }),
    confirmLabel: t("common.delete"),
  });
  if (!ok || !institutionId.value) return;
  const result = await run(() => $fetch<{ data: AssessmentSetup }>(`/api/assessment/schemes/${scheme.id}`, {
    method: "DELETE",
    query: { institution_id: institutionId.value },
  }));
  if (result) onSaved(result.data);
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex justify-end">
      <AcademicsSchoolSwitcher />
    </div>

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="4"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('assessment.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="!current"
        key="no-school"
        icon="i-lucide-school"
        :title="t('academics.noSchool.title')"
        :description="t('academics.noSchool.description')"
        class="surface py-16"
      />

      <div
        v-else-if="setup"
        key="content"
        class="space-y-10"
      >
        <section class="space-y-4">
          <UPageCard
            :title="t('assessment.settings.schemes.title')"
            :description="t('assessment.settings.schemes.description', { school: current.name })"
            variant="naked"
            orientation="horizontal"
          >
            <UDropdownMenu
              :items="addItems"
              :content="{ align: 'end' }"
            >
              <UButton
                :label="t('assessment.settings.schemes.add')"
                icon="i-lucide-plus"
                trailing-icon="i-lucide-chevron-down"
                class="w-fit lg:ms-auto"
              />
            </UDropdownMenu>
          </UPageCard>

          <AppEmpty
            v-if="activeSchemes.length === 0"
            size="sm"
            icon="i-lucide-award"
            :title="t('assessment.settings.schemes.empty')"
            class="surface py-12"
          />

          <div
            v-else
            v-auto-animate
            class="grid items-start gap-4 md:grid-cols-2 2xl:grid-cols-3"
          >
            <AssessmentSchemeCard
              v-for="scheme in activeSchemes"
              :key="scheme.id"
              :scheme="scheme"
              :is-default="scheme.id === setup.default_scheme_id"
              :levels="levelNames(scheme.id)"
              @open="showDetails(scheme)"
            />
          </div>

          <p
            v-if="retiredCount > 0"
            class="text-sm text-muted"
          >
            {{ t("assessment.settings.schemes.retired", { count: retiredCount }, retiredCount) }}
          </p>
        </section>

        <AssessmentSettingsForm
          :institution-id="current.id"
          :setup="setup"
          :levels="levels"
          @saved="onSaved"
        />

        <AssessmentComponentsForm
          :institution-id="current.id"
          :setup="setup"
          :levels="levels"
          @saved="onSaved"
        />
      </div>
    </div>

    <AssessmentSchemeDetails
      v-if="viewing"
      v-model:open="detailsOpen"
      :scheme="viewing"
      :is-default="viewing.id === setup?.default_scheme_id"
      :levels="levelNames(viewing.id)"
      @edit="openEdit(viewing)"
      @remove="remove(viewing)"
    />

    <AssessmentSchemeForm
      v-if="current"
      v-model:open="formOpen"
      :institution-id="current.id"
      :scheme="editing"
      :preset="preset"
      @saved="onSaved"
    />
  </div>
</template>
