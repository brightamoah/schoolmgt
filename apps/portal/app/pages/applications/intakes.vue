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
const selectedId = ref<string | null>(null);

const { data: yearData } = useCachedFetch<AcademicYearListResponse>("/api/academics/years", {
  key: () => `academic-years-${institution.id}`,
  query: { institution_id: institution.id },
});
const { data: levelData } = useCachedFetch<{ data: EducationLevel[] }>("/api/academics/levels", {
  key: () => `academic-levels-${institution.id}`,
  query: { institution_id: institution.id },
});
const { data, status, error, refresh } = useCachedFetch<{ data: Intake[] }>("/api/applications/intakes", {
  key: () => `intakes-${institution.id}`,
  query: { institution_id: institution.id },
});

const years = computed<AcademicYear[]>(() => (yearData.value?.data ?? []).filter(year =>
  year.status !== "closed" || year.id === editing.value?.academic_year_id));
const levels = computed<EducationLevel[]>(() => levelData.value?.data ?? []);
const intakes = computed<Intake[]>(() => data.value?.data ?? []);
const loading = computed<boolean>(() => status.value === "pending" && !data.value);
const today = computed<string>(() => localDate(institution.timezone));

const selected = computed<Intake | null>(() =>
  intakes.value.find(item => item.id === selectedId.value) ?? null,
);
const detailsOpen = computed<boolean>({
  get: () => selected.value !== null,
  set: (value) => {
    if (!value) selectedId.value = null;
  },
});

function intakeStats(intake: Intake) {
  const taken = intake.levels.reduce((sum, item) => sum + item.taken, 0);
  const limited = intake.levels.filter(item => item.seats !== null);
  const seats = limited.reduce((sum, item) => sum + (item.seats ?? 0), 0);
  const full = limited.length > 0 && taken >= seats;
  return {
    taken,
    seats,
    hasLimits: limited.length > 0,
    full,
  };
}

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
  if (selectedId.value === intake.id) selectedId.value = null;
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
  <div class="space-y-5">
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
        class="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
      >
        <li
          v-for="intake in intakes"
          :key="intake.id"
          class="surface hover-lift flex flex-col justify-between gap-4 p-5"
        >
          <div class="space-y-3.5">
            <header class="flex items-start justify-between gap-2">
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <UButton
                    :label="intake.name"
                    color="neutral"
                    variant="link"
                    class="p-0 text-left text-base font-semibold text-highlighted hover:text-primary"
                    @click="selectedId = intake.id"
                  />

                  <UBadge
                    :label="acceptsApplications(intake, today)
                      ? t('applications.intakes.accepting')
                      : intake.status === 'open'
                        ? t('applications.intakes.outsideDates')
                        : t(`applications.intakes.statuses.${intake.status}`)"
                    :color="acceptsApplications(intake, today) ? 'success' : 'neutral'"
                    variant="subtle"
                    size="sm"
                  />
                </div>

                <p class="text-xs text-muted tabular-nums">
                  {{ intake.year_name }} · {{ formatDay(intake.opens_on, locale) }} – {{ formatDay(intake.closes_on, locale) }}
                </p>
              </div>

              <div
                v-if="canManage"
                class="flex shrink-0 items-center gap-0.5"
              >
                <UButton
                  icon="i-lucide-pencil"
                  color="neutral"
                  variant="ghost"
                  size="xs"
                  :aria-label="t('common.edit')"
                  @click="openForm(intake)"
                />

                <UButton
                  icon="i-lucide-trash-2"
                  color="error"
                  variant="ghost"
                  size="xs"
                  :disabled="intake.application_count > 0"
                  :aria-label="t('common.delete')"
                  @click="remove(intake)"
                />
              </div>
            </header>

            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-3 text-xs">
                <span class="text-muted">
                  {{ t("applications.intakes.levelCount", { count: intake.levels.length }) }}
                </span>

                <span class="font-medium tabular-nums text-default">
                  {{ intakeStats(intake).hasLimits
                    ? t("applications.intakes.takenOf", { taken: intakeStats(intake).taken, seats: intakeStats(intake).seats })
                    : t("applications.intakes.taken", { taken: intakeStats(intake).taken }) }}
                </span>
              </div>

              <UProgress
                v-if="intakeStats(intake).hasLimits"
                :model-value="Math.min(intakeStats(intake).taken, intakeStats(intake).seats)"
                :max="intakeStats(intake).seats"
                size="xs"
                :color="intakeStats(intake).full ? 'warning' : 'primary'"
              />
            </div>
          </div>

          <footer class="flex items-center justify-between gap-2 border-t border-default pt-3">
            <span class="inline-flex items-center gap-1.5 text-xs text-muted tabular-nums">
              <UIcon
                name="i-lucide-users-round"
                class="size-3.5 shrink-0 text-dimmed"
              />

              <span>{{ t("applications.intakes.count", { count: intake.application_count }) }}</span>
            </span>

            <UButton
              :label="t('applications.intakes.details')"
              trailing-icon="i-lucide-chevron-right"
              color="neutral"
              variant="ghost"
              size="xs"
              @click="selectedId = intake.id"
            />
          </footer>
        </li>
      </ul>
    </div>

    <ApplicationsIntakeDetails
      v-model:open="detailsOpen"
      :intake="selected"
      :today="today"
      :can-manage="canManage"
      @edit="openForm($event)"
      @delete="remove($event)"
    />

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
