<script lang="ts" setup>
import type { AcademicYear, AcademicYearListResponse, EducationLevel, Institution, Intake } from "@athena/contracts";
import { acceptsApplications, localDate } from "@athena/contracts";

const { institution } = defineProps<{ institution: Institution }>();

const { t, locale } = useI18n();
const optimistic = useOptimistic();
const { can } = usePermissions();
const confirm = useConfirm();

const canManage = computed<boolean>(() => can("admissions.manage"));
const formOpen = ref<boolean>(false);
const editing = ref<Intake | null>(null);

const { data: yearData } = useFetch<AcademicYearListResponse>("/api/academics/years", {
  method: "GET",
  key: () => `academic-years-${institution.id}`,
  query: { institution_id: institution.id },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const { data: levelData } = useFetch<{ data: EducationLevel[] }>("/api/academics/levels", {
  method: "GET",
  key: () => `academic-levels-${institution.id}`,
  query: { institution_id: institution.id },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const { data, status, error, refresh } = useFetch<{ data: Intake[] }>("/api/applications/intakes", {
  method: "GET",
  key: () => `intakes-${institution.id}`,
  query: { institution_id: institution.id },
  lazy: true,
  getCachedData: getCachedFetchData,
});

const years = computed<AcademicYear[]>(() => (yearData.value?.data ?? []).filter(year =>
  year.status !== "closed" || year.id === editing.value?.academic_year_id));
const levels = computed<EducationLevel[]>(() => levelData.value?.data ?? []);
const intakes = computed<Intake[]>(() => data.value?.data ?? []);
const loading = computed<boolean>(() => status.value === "pending" && !data.value);
const today = computed<string>(() => localDate(institution.timezone));

function openForm(intake: Intake | null) {
  editing.value = intake;
  formOpen.value = true;
}

async function remove(intake: Intake) {
  const ok = await confirm({
    type: "delete",
    title: t("applications.intakes.deleteTitle"),
    description: t("applications.intakes.deleteDescription", { name: intake.name }),
    confirmLabel: t("common.delete"),
  });
  if (!ok) return;
  await optimistic(
    data,
    shown => ({
      ...shown,
      data: shown.data.filter(item => item.id !== intake.id),
    }),
    () => $fetch(`/api/applications/intakes/${intake.id}`, {
      method: "DELETE",
      query: { institution_id: institution.id },
    }),
    refresh,
  );
}
</script>

<template>
  <div class="space-y-6">
    <div
      v-if="canManage"
      class="flex justify-end"
    >
      <UButton
        :label="t('applications.intakes.create')"
        icon="i-lucide-plus"
        :disabled="years.length === 0 || levels.length === 0"
        @click="openForm(null)"
      />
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
        :title="t('applications.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="intakes.length === 0"
        key="empty"
        icon="i-lucide-users-round"
        :title="t('applications.intakes.empty.title')"
        :description="t('applications.intakes.empty.description')"
        class="surface py-16"
      />

      <ul
        v-else
        key="list"
        v-auto-animate
        class="grid gap-4 lg:grid-cols-2"
      >
        <li
          v-for="intake in intakes"
          :key="intake.id"
          class="surface space-y-4 p-5"
        >
          <header class="flex items-start justify-between gap-3">
            <div class="space-y-1">
              <h3 class="flex flex-wrap items-center gap-2 font-semibold text-highlighted">
                {{ intake.name }}
                <UBadge
                  :label="acceptsApplications(intake, today)
                    ? t('applications.intakes.accepting')
                    : intake.status === 'open'
                      ? t('applications.intakes.outsideDates')
                      : t(`applications.intakes.statuses.${intake.status}`)"
                  :color="acceptsApplications(intake, today) ? 'success' : 'neutral'"
                  variant="subtle"
                />
              </h3>

              <p class="text-sm text-muted">
                {{ intake.year_name }} · {{ formatDay(intake.opens_on, locale) }} – {{ formatDay(intake.closes_on, locale) }}
              </p>
            </div>

            <div
              v-if="canManage"
              class="flex gap-1"
            >
              <UButton
                icon="i-lucide-pencil"
                color="neutral"
                variant="ghost"
                size="sm"
                :aria-label="t('common.edit')"
                @click="openForm(intake)"
              />

              <UButton
                icon="i-lucide-trash-2"
                color="error"
                variant="ghost"
                size="sm"
                :disabled="intake.application_count > 0"
                :aria-label="t('common.delete')"
                @click="remove(intake)"
              />
            </div>
          </header>

          <ul class="space-y-3 text-sm">
            <li
              v-for="level in intake.levels"
              :key="level.level_id"
              class="space-y-1"
            >
              <p class="flex justify-between gap-4">
                <span class="text-default">{{ level.level_name }}</span>

                <span class="tabular-nums text-muted">
                  {{ level.seats === null
                    ? t("applications.intakes.taken", { taken: level.taken })
                    : t("applications.intakes.takenOf", { taken: level.taken, seats: level.seats }) }}
                </span>
              </p>

              <UProgress
                v-if="level.seats !== null"
                :model-value="Math.min(level.taken, level.seats)"
                :max="level.seats"
                size="sm"
                :color="level.taken >= level.seats ? 'warning' : 'primary'"
              />
            </li>
          </ul>

          <p class="text-sm text-muted">
            {{ t("applications.intakes.count", { count: intake.application_count }) }}
          </p>
        </li>
      </ul>
    </div>

    <ApplicationsIntakeForm
      v-model:open="formOpen"
      :institution="institution"
      :years="years"
      :levels="levels"
      :intake="editing"
      @saved="refresh()"
    />
  </div>
</template>
