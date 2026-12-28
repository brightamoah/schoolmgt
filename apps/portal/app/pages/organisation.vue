<script lang="ts" setup>
import type { Position } from "@athena/contracts";
import type { TabsItem } from "@nuxt/ui";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth", "permission"],
  permission: "organisation.view",
  pageTitle: "organisation.title",
  pageDescription: "organisation.description",
  pageWidth: "xl",
});

const { t } = useI18n();
const optimistic = useOptimistic();
const { can } = usePermissions();
const confirm = useConfirm();
const { run, pending } = useApiAction();
const { institutions } = useCurrentInstitution();

type View = "directory" | "chart";

const { data, status, error, refresh } = useFetch<{ data: Position[] }>("/api/organisation/positions", {
  method: "GET",
  key: "organisation-positions",
  lazy: true,
});
const positions = computed<Position[]>(() => data.value?.data ?? []);
const loading = computed<boolean>(() => status.value === "pending" && !data.value);
const canManage = computed<boolean>(() => can("organisation.manage"));

const view = useCookie<View>("athena-organogram-view", {
  default: () => "directory",
  sameSite: "lax",
});
const viewItems = computed<TabsItem[]>(() => [
  {
    label: t("organisation.views.directory"),
    icon: "i-lucide-folder-tree",
    value: "directory",
  },
  {
    label: t("organisation.views.chart"),
    icon: "i-lucide-network",
    value: "chart",
  },
]);

const search = ref<string>("");
const query = computed<string>(() => search.value.trim().toLocaleLowerCase());
function matches(position: Position): boolean {
  return [
    position.title,
    position.department ?? "",
    ...position.holders.map(holder => holder.name),
  ].some(text => text.toLocaleLowerCase().includes(query.value));
}
const found = computed<Position[]>(() => (query.value
  ? positions.value.filter(matches)
  : positions.value));

const chosenId = ref<string>("");
const detailsOpen = ref<boolean>(false);
const formOpen = ref<boolean>(false);
const editing = ref<Position | null>(null);
const newParent = ref<string | null>(null);

const chosen = computed<Position | null>(() => positions.value.find(item => item.id === chosenId.value) ?? null);
const manager = computed<Position | null>(() =>
  positions.value.find(item => item.id === chosen.value?.parent_id) ?? null);
const reports = computed<Position[]>(() => positions.value.filter(item => item.parent_id === chosenId.value));

function show(id: string) {
  chosenId.value = id;
  detailsOpen.value = true;
}
function add(parentId: string | null) {
  detailsOpen.value = false;
  editing.value = null;
  newParent.value = parentId;
  formOpen.value = true;
}
function edit(position: Position) {
  detailsOpen.value = false;
  editing.value = position;
  formOpen.value = true;
}

async function move(id: string, parentId: string | null) {
  const result = await optimistic(
    data,
    shown => ({
      ...shown,
      data: shown.data.map(item => (item.id === id
        ? { ...item, parent_id: parentId }
        : item)),
    }),
    () => $fetch(`/api/organisation/positions/${id}/move`, {
      method: "POST",
      body: { parent_id: parentId },
    }),
    refresh,
  );
  if (result) await refresh();
}

async function remove(position: Position) {
  detailsOpen.value = false;
  const confirmed = await confirm({
    type: "delete",
    title: t("organisation.deleteConfirm.title", { title: position.title }),
    description: t("organisation.deleteConfirm.description"),
    confirmLabel: t("common.delete"),
  });
  if (!confirmed) return;
  const result = await run(() => $fetch(`/api/organisation/positions/${position.id}`, { method: "DELETE" }));
  if (result) await refresh();
}

/** A usual school structure to rename and fill; `parent` is the index of an earlier entry. */
const STARTER = [
  { key: "board", parent: null },
  { key: "head", parent: 0 },
  { key: "deputyAcademic", parent: 1 },
  { key: "deputyAdministration", parent: 1 },
  { key: "departmentHead", parent: 2 },
  { key: "teacher", parent: 4 },
  { key: "bursar", parent: 3 },
  { key: "secretary", parent: 3 },
] as const;
async function useStarter() {
  const result = await run(() => $fetch<{ data: Position[] }>("/api/organisation/positions/starter", {
    method: "POST",
    body: {
      positions: STARTER.map(item => ({
        title: t(`organisation.starter.${item.key}`),
        parent: item.parent,
      })),
    },
  }));
  if (result) data.value = result;
}
</script>

<template>
  <div class="space-y-6">
    <div
      v-if="positions.length > 0"
      class="flex flex-wrap items-center justify-between gap-3"
    >
      <UTabs
        v-model="view"
        :items="viewItems"
        :content="false"
        size="sm"
      />

      <div class="flex flex-wrap w-full gap-2 sm:w-auto">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          :placeholder="t('organisation.search')"
          :aria-label="t('organisation.search')"
          class="min-w-44 flex-1 sm:w-64"
        />

        <UButton
          v-if="canManage"
          :label="t('organisation.form.add')"
          icon="i-lucide-plus"
          @click="add(null)"
        />
      </div>
    </div>

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="6"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('organisation.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="positions.length === 0"
        key="empty"
        icon="i-lucide-network"
        :title="t('organisation.empty.title')"
        :description="canManage ? t('organisation.empty.manager') : t('organisation.empty.description')"
        :actions="canManage
          ? [
            { label: t('organisation.empty.starter'), icon: 'i-lucide-network', loading: pending, onClick: useStarter },
            { label: t('organisation.form.add'), icon: 'i-lucide-plus', color: 'neutral', variant: 'outline', onClick: () => add(null) },
          ]
          : []"
        class="surface py-16"
      />

      <AppEmpty
        v-else-if="found.length === 0"
        key="no-match"
        icon="i-lucide-users-round"
        :title="t('organisation.noMatch')"
        class="surface py-16"
      />

      <OrganisationDirectory
        v-else-if="view === 'directory'"
        key="directory"
        :positions="query ? withAncestors(positions, matches) : positions"
        :searching="query !== ''"
        @pick="show"
      />

      <div
        v-else
        key="chart"
        class="space-y-2"
      >
        <OrganisationChart
          :positions="positions"
          :editable="canManage"
          :highlighted="query ? new Set(found.map(item => item.id)) : null"
          @pick="show"
          @move="move"
        />

        <p
          v-if="canManage"
          class="text-sm text-muted"
        >
          {{ t("organisation.dragHint") }}
        </p>
      </div>
    </div>

    <USlideover
      v-model:open="detailsOpen"
      :title="chosen?.title"
      :description="chosen?.department ?? undefined"
    >
      <template #body>
        <div
          v-if="chosen"
          class="space-y-6"
        >
          <section class="space-y-3">
            <h3 class="text-sm font-medium text-muted">
              {{ t("organisation.details.heldBy") }}
            </h3>

            <p
              v-if="chosen.holders.length === 0"
              class="text-sm text-warning"
            >
              {{ t("organisation.vacant") }}
            </p>

            <UUser
              v-for="holder in chosen.holders"
              :key="holder.user_id"
              :name="holder.name"
              :avatar="{
                text: generateInitials(holder.name),
                alt: holder.name,
                style: { backgroundColor: generateColor(holder.user_id) },
                ui: {
                  fallback: 'text-ink-highlighted',
                },
              }"
            />
          </section>

          <section
            v-if="manager"
            class="space-y-2"
          >
            <h3 class="text-sm font-medium text-muted">
              {{ t("organisation.form.reportsTo") }}
            </h3>

            <UButton
              :label="manager.title"
              color="neutral"
              variant="outline"
              trailing-icon="i-lucide-arrow-up"
              @click="show(manager.id)"
            />
          </section>

          <section
            v-if="reports.length > 0"
            class="space-y-2"
          >
            <h3 class="text-sm font-medium text-muted">
              {{ t("organisation.details.reports") }}
            </h3>

            <div class="flex flex-wrap gap-2">
              <UButton
                v-for="report in reports"
                :key="report.id"
                :label="report.title"
                color="neutral"
                variant="outline"
                @click="show(report.id)"
              />
            </div>
          </section>

          <section
            v-if="institutions.length > 1"
            class="space-y-2"
          >
            <h3 class="text-sm font-medium text-muted">
              {{ t("organisation.form.school") }}
            </h3>

            <p class="text-sm">
              {{ institutions.find(item => item.id === chosen?.institution_id)?.name ?? t("organisation.form.allSchools") }}
            </p>
          </section>
        </div>
      </template>

      <template
        v-if="canManage && chosen"
        #footer
      >
        <div class="flex w-full flex-wrap gap-2">
          <UButton
            :label="t('common.edit')"
            icon="i-lucide-pencil"
            @click="edit(chosen)"
          />

          <UButton
            :label="t('organisation.addBelow')"
            icon="i-lucide-plus"
            color="neutral"
            variant="outline"
            @click="add(chosen.id)"
          />

          <UButton
            icon="i-lucide-trash-2"
            color="error"
            variant="ghost"
            :aria-label="t('common.delete')"
            class="ms-auto"
            @click="remove(chosen)"
          />
        </div>
      </template>
    </USlideover>

    <OrganisationPositionForm
      v-if="canManage"
      v-model:open="formOpen"
      :positions="positions"
      :position="editing"
      :parent-id="newParent"
      @saved="refresh()"
    />
  </div>
</template>
