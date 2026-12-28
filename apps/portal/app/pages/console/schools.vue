<script lang="ts" setup>
import type { PlatformSchool, PlatformSchoolListResponse, TenantStatus } from "@athena/contracts";
import type { BadgeProps, TableColumn } from "@nuxt/ui";

definePageMeta({
  layout: "console",
  middleware: "console",
  pageTitle: "platform.schools.title",
  pageDescription: "platform.schools.description",
  pageWidth: "xl",
});

const { t, locale } = useI18n();

const {
  data,
  rows: schools,
  total,
  error,
  refresh,
  loading,
  updating,
  search,
  page,
  sorting,
  header,
} = usePagedList<PlatformSchoolListResponse>("/api/platform/schools", {
  name: "console-schools",
  filters: () => ({}),
  searchIn: school => [school.name, school.slug],
  id: school => school.id,
});

const formOpen = ref<boolean>(false);
const detailsOpen = ref<boolean>(false);
const selected = ref<PlatformSchool | null>(null);

function show(school: PlatformSchool) {
  selected.value = school;
  detailsOpen.value = true;
}

const STATUS_COLOR: Record<TenantStatus, BadgeProps["color"]> = {
  trial: "info",
  active: "success",
  past_due: "warning",
  suspended: "error",
  offboarding: "neutral",
  deleted: "neutral",
};

const columns = computed<TableColumn<PlatformSchool>[]>(() => [
  {
    accessorKey: "name",
    header: header(t("platform.schools.columns.school")),
  },
  {
    accessorKey: "host",
    header: header(t("platform.schools.columns.address")),
  },
  {
    accessorKey: "status",
    header: t("common.status"),
    meta: {
      class: { th: "w-36" },
    },
  },
  {
    accessorKey: "created_at",
    header: header(t("platform.schools.columns.created")),
    meta: {
      class: { th: "w-36" },
    },
  },
]);
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <UInput
        v-model="search"
        type="search"
        icon="i-lucide-search"
        :placeholder="t('platform.schools.search')"
        :aria-label="t('platform.schools.search')"
        class="w-full sm:w-72"
      />

      <UButton
        :label="t('platform.schools.create')"
        icon="i-lucide-plus"
        :disabled="!data"
        @click="formOpen = true"
      />
    </div>

    <AppLoadError
      v-if="error"
      :title="t('platform.schools.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <SettingsSkeleton
      v-else-if="loading"
      :rows="5"
    />

    <AppDataTable
      v-else
      v-model:page="page"
      v-model:sorting="sorting"
      :data="schools"
      :columns="columns"
      :loading="updating"
      :total="total"
      loaded
      :page-size="LIST_PAGE"
      @select="(_: Event, row: { original: PlatformSchool }) => show(row.original)"
    >
      <template #empty>
        <AppEmpty
          icon="i-lucide-building-2"
          :title="search.trim() ? t('platform.schools.noMatch') : t('platform.schools.empty')"
        />
      </template>

      <template #name-cell="{ row }">
        <UButton
          :label="row.original.name"
          color="neutral"
          variant="link"
          class="max-w-full truncate p-0 font-medium text-highlighted"
          @click.stop="show(row.original)"
        />
      </template>

      <template #host-cell="{ row }">
        <span class="break-all text-muted">{{ row.original.host ?? t("platform.schools.noAddress") }}</span>
      </template>

      <template #status-cell="{ row }">
        <UBadge
          :label="t(`settings.institution.statuses.${row.original.status}`)"
          :color="STATUS_COLOR[row.original.status]"
          variant="subtle"
          size="sm"
        />
      </template>

      <template #created_at-cell="{ row }">
        <span class="whitespace-nowrap text-muted">{{ formatDate(row.original.created_at, locale) }}</span>
      </template>
    </AppDataTable>

    <PlatformSchoolForm
      v-if="data"
      v-model:open="formOpen"
      :host-suffix="data.host_suffix"
      @created="refresh()"
    />

    <PlatformSchoolDetails
      v-if="selected"
      :key="selected.id"
      v-model:open="detailsOpen"
      :school="selected"
      @changed="refresh()"
    />
  </div>
</template>
