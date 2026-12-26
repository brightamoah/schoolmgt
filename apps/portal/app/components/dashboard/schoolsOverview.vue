<script lang="ts" setup>
const { t } = useI18n();
const localePath = useLocalePath();
const { can } = usePermissions();
const { institutions, current, select, loading } = useCurrentInstitution();

const canManageSettings = computed<boolean>(() => can("settings.manage"));
</script>

<template>
  <section
    v-if="loading || institutions.length > 0"
    class="surface overflow-hidden"
  >
    <header class="flex items-center justify-between gap-3 border-b border-default px-5 py-3.5">
      <div class="flex items-center gap-2.5">
        <UIcon
          name="i-lucide-school"
          class="size-4 shrink-0 text-primary"
        />

        <h3 class="font-semibold text-highlighted">
          {{ t("admin.dashboard.schools.title") }}
        </h3>

        <UBadge
          v-if="institutions.length > 0"
          :label="String(institutions.length)"
          color="neutral"
          variant="subtle"
          size="xs"
        />
      </div>

      <UButton
        v-if="canManageSettings"
        :label="t('admin.dashboard.manage')"
        :to="localePath('/settings/schools')"
        color="neutral"
        variant="link"
        size="sm"
        trailing-icon="i-lucide-arrow-right"
        class="-me-2"
      />
    </header>

    <ul
      v-if="loading"
      class="divide-y divide-default"
    >
      <li
        v-for="row in 2"
        :key="row"
        class="flex items-center justify-between gap-3 px-5 py-3.5"
      >
        <div class="space-y-1.5">
          <USkeleton class="h-4 w-40" />

          <USkeleton class="h-3 w-28" />
        </div>

        <USkeleton class="h-5 w-16" />
      </li>
    </ul>

    <ul
      v-else
      class="divide-y divide-default"
    >
      <li
        v-for="school in institutions"
        :key="school.id"
        class="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-muted/40"
      >
        <div class="min-w-0 flex-1 space-y-0.5">
          <p class="flex items-center gap-2 text-sm font-medium text-highlighted">
            <span class="truncate">{{ school.name }}</span>

            <span class="shrink-0 text-[11px] text-dimmed">
              {{ school.code }}
            </span>
          </p>

          <p class="truncate text-xs text-muted">
            {{ t("admin.dashboard.schools.campuses", { count: school.campuses.length }, school.campuses.length) }} · {{ school.timezone }}
          </p>
        </div>

        <UBadge
          v-if="current?.id === school.id"
          :label="t('admin.dashboard.schools.active')"
          color="primary"
          variant="subtle"
          size="sm"
        />

        <UButton
          v-else
          :label="t('admin.dashboard.schools.switchTo')"
          color="neutral"
          variant="ghost"
          size="xs"
          @click="select(school.id)"
        />
      </li>
    </ul>
  </section>
</template>
