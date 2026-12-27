<script lang="ts" setup>
import type { PlatformSchool, PlatformSchoolListResponse, TenantStatus } from "@athena/contracts";
import type { BadgeProps, TableColumn } from "@nuxt/ui";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth", "platform"],
  pageTitle: "platform.schools.title",
  pageDescription: "platform.schools.description",
  pageWidth: "xl",
});

const { t, locale } = useI18n();
const localePath = useLocalePath();

const PAGE_SIZE = 20;
const page = ref<number>(1);
const search = ref<string>("");
const settledSearch = useDebounced(search);
watch(settledSearch, () => {
  page.value = 1;
});

const { data, status, error, refresh } = useFetch<PlatformSchoolListResponse>("/api/platform/schools", {
  method: "GET",
  key: () => `platform-schools-${settledSearch.value}-${page.value}`,
  query: computed(() => ({
    search: settledSearch.value.trim() || undefined,
    page: page.value,
    page_size: PAGE_SIZE,
  })),
  lazy: true,
});
const schools = computed<PlatformSchool[]>(() => data.value?.data ?? []);
const needsTwoFactor = computed<boolean>(() =>
  (error.value?.data as { statusText?: string } | undefined)?.statusText === "PLATFORM_TWO_FACTOR_REQUIRED");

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
    header: t("platform.schools.columns.school"),
  },
  {
    accessorKey: "host",
    header: t("platform.schools.columns.address"),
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
    header: t("platform.schools.columns.created"),
    meta: {
      class: { th: "w-36" },
    },
  },
]);
</script>

<template>
  <div class="space-y-5">
    <div
      v-if="needsTwoFactor"
      role="alert"
      class="flex flex-col items-center gap-5 px-6 py-14 text-center surface"
    >
      <UIcon
        name="i-lucide-shield-check"
        class="size-10 text-primary"
      />

      <div class="max-w-md space-y-1.5">
        <h2 class="text-base font-semibold text-highlighted">
          {{ t("platform.schools.twoFactor.title") }}
        </h2>

        <p class="text-sm text-pretty text-muted">
          {{ t("platform.schools.twoFactor.description") }}
        </p>
      </div>

      <UButton
        :label="t('platform.schools.twoFactor.action')"
        :to="localePath('/settings/security')"
        icon="i-lucide-shield"
      />
    </div>

    <template v-else>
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
        v-else-if="status === 'pending' && !data"
        :rows="5"
      />

      <AppDataTable
        v-else
        v-model:page="page"
        :data="schools"
        :columns="columns"
        :loading="status === 'pending'"
        :total="data?.meta.total ?? 0"
        :page-size="PAGE_SIZE"
        @select="(_: Event, row: { original: PlatformSchool }) => show(row.original)"
      >
        <template #empty>
          <UEmpty
            variant="naked"
            :title="settledSearch ? t('platform.schools.noMatch') : t('platform.schools.empty')"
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
    </template>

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
