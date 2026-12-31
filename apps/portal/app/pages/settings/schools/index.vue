<script lang="ts" setup>
import type { Campus, Institution } from "@athena/contracts";

definePageMeta({
  middleware: ["auth", "permission"],
  permission: "settings.manage",
});

const { t } = useI18n();
const { user } = useUserSession();
const { institutions, loading, error, refresh } = useCurrentInstitution();

const schoolOpen = ref<boolean>(false);
const campusOpen = ref<boolean>(false);
const editingSchool = ref<Institution | null>(null);
const campusSchool = ref<Institution | null>(null);
const editingCampus = ref<Campus | null>(null);

function openSchool(institution: Institution) {
  editingSchool.value = institution;
  schoolOpen.value = true;
}

function openCampus(institution: Institution, campus: Campus | null) {
  campusSchool.value = institution;
  editingCampus.value = campus;
  campusOpen.value = true;
}

const { stageName } = useSchoolForm();
const localePath = useLocalePath();
const newSchoolPath = computed<string>(() => localePath("/settings/schools/new"));

function details(institution: Institution): string {
  return t("settings.schools.details", {
    type: t(`settings.schools.types.${institution.type}`),
    calendar: t(`settings.schools.calendars.${institution.calendar_structure}`),
    currency: institution.currency,
  });
}

/** "Ghana (GES) · Creche – Junior High School (JHS)" */
function system(institution: Institution): string {
  const label = t(`settings.schools.systems.${institution.education_system}.label`);
  const first = institution.stages[0];
  const last = institution.stages.at(-1);
  if (!first || !last) return label;
  const range = first === last
    ? stageName(institution.education_system, first)
    : `${stageName(institution.education_system, first)} – ${stageName(institution.education_system, last)}`;
  return `${label} · ${range}`;
}

function place(campus: Campus): string {
  return [campus.address_line1, campus.city, campus.region].filter(Boolean).join(", ");
}
</script>

<template>
  <div class="space-y-4">
    <UPageCard
      :title="t('settings.schools.title')"
      :description="t('settings.schools.description')"
      variant="naked"
      orientation="horizontal"
    >
      <UButton
        v-if="institutions.length > 0 && user?.role === 'tenant_admin'"
        :label="t('settings.schools.add')"
        icon="i-lucide-plus"
        :to="newSchoolPath"
        class="w-fit lg:ms-auto"
      />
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
        :title="t('settings.schools.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <div
        v-else-if="institutions.length === 0"
        key="empty"
        class="surface grid items-center gap-8 p-8 md:grid-cols-[1fr_auto]"
      >
        <div class="max-w-md space-y-3">
          <h3 class="text-lg font-semibold tracking-tight text-highlighted">
            {{ t("settings.schools.empty.title") }}
          </h3>

          <p class="text-sm leading-relaxed text-muted">
            {{ t("settings.schools.empty.description") }}
          </p>

          <UButton
            :label="t('settings.schools.add')"
            icon="i-lucide-plus"
            :to="newSchoolPath"
            class="mt-2"
          />
        </div>

        <DoodleCampusSketch class="hidden w-64 text-muted md:block" />
      </div>

      <template v-else>
        <article
          v-for="institution in institutions"
          :key="institution.id"
          class="surface overflow-hidden"
        >
          <header class="flex flex-wrap items-start justify-between gap-4 p-5">
            <div class="space-y-1">
              <div class="flex items-center gap-2.5">
                <h3 class="text-base font-semibold tracking-tight text-highlighted">
                  {{ institution.name }}
                </h3>

                <span class="text-xs text-muted">{{ institution.code }}</span>

                <UBadge
                  v-if="institution.status !== 'active'"
                  :label="t(`settings.schools.statuses.${institution.status}`)"
                  color="neutral"
                  variant="subtle"
                  size="sm"
                />
              </div>

              <p class="text-sm text-toned">
                {{ system(institution) }}
              </p>

              <p class="text-sm text-muted">
                {{ details(institution) }}
              </p>
            </div>

            <UButton
              :label="t('common.edit')"
              icon="i-lucide-pencil"
              color="neutral"
              variant="outline"
              size="sm"
              @click="openSchool(institution)"
            />
          </header>

          <div class="border-t border-default">
            <div class="flex items-center justify-between px-5 pt-4 pb-2">
              <h4 class="text-xs font-medium tracking-wide text-muted uppercase">
                {{ t("settings.schools.campuses") }}
              </h4>

              <UButton
                :label="t('settings.schools.addCampus')"
                icon="i-lucide-plus"
                color="neutral"
                variant="ghost"
                size="xs"
                @click="openCampus(institution, null)"
              />
            </div>

            <ul
              v-auto-animate
              class="divide-y divide-default"
            >
              <li
                v-for="campus in institution.campuses"
                :key="campus.id"
                class="flex items-center gap-4 px-5 py-3"
              >
                <UIcon
                  name="i-lucide-map-pin"
                  class="size-4 shrink-0 text-primary"
                />

                <div class="min-w-0 flex-1">
                  <p class="flex flex-wrap items-center gap-2 text-sm font-medium text-highlighted">
                    {{ campus.name }}
                    <UBadge
                      v-if="campus.is_main"
                      :label="t('settings.schools.main')"
                      color="primary"
                      variant="subtle"
                      size="sm"
                    />

                    <UBadge
                      v-if="campus.status === 'inactive'"
                      :label="t('settings.schools.campusStatuses.inactive')"
                      color="neutral"
                      variant="subtle"
                      size="sm"
                    />
                  </p>

                  <p class="truncate text-xs text-muted">
                    <span class="">{{ campus.code }}</span>

                    <template v-if="place(campus)">
                      <span class="mx-1.5 text-dimmed">·</span>{{ place(campus) }}
                    </template>
                  </p>
                </div>

                <UButton
                  icon="i-lucide-pencil"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  :aria-label="t('settings.schools.editCampus')"
                  @click="openCampus(institution, campus)"
                />
              </li>
            </ul>
          </div>
        </article>
      </template>
    </div>

    <SchoolsSchoolForm
      v-model:open="schoolOpen"
      :institution="editingSchool"
      @saved="refresh()"
    />

    <SchoolsCampusForm
      v-if="campusSchool"
      v-model:open="campusOpen"
      :institution="campusSchool"
      :campus="editingCampus"
      @saved="refresh()"
    />
  </div>
</template>
