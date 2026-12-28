<script lang="ts" setup>
import type { EducationLevel } from "@athena/contracts";
import type { DropdownMenuItem } from "@nuxt/ui";

const { t } = useI18n();
const optimistic = useOptimistic();
const terms = useAcademicTerms();
const { current } = useCurrentInstitution();
const { can } = usePermissions();
const confirm = useConfirm();
const { run, pending } = useApiAction();

const canManage = computed<boolean>(() => can("academics.manage"));
const formOpen = ref<boolean>(false);
const editing = ref<EducationLevel | null>(null);

const { data, status, error, refresh } = useFetch<{ data: EducationLevel[] }>("/api/academics/levels", {
  method: "GET",
  key: () => `academic-levels-${current.value?.id}`,
  query: {
    institution_id: computed(() => current.value?.id),
  },
  lazy: true,
  getCachedData: getCachedFetchData,
});

const levels = computed<EducationLevel[]>(() => data.value?.data ?? []);
const loading = computed<boolean>(() => status.value === "pending" && !data.value);

function openForm(level: EducationLevel | null) {
  editing.value = level;
  formOpen.value = true;
}

function ages(level: EducationLevel): string | null {
  if (level.age_from === null) return null;
  return level.age_to === null
    ? t("academics.levels.agesFrom", { from: level.age_from })
    : t("academics.levels.ages", { from: level.age_from, to: level.age_to });
}

const setupOpen = ref<boolean>(false);
const { stageName } = useSchoolForm();

function onSetUp(created: EducationLevel[]) {
  data.value = { data: created };
}

/** Stage heading shown above the first level of each stage ("Junior High School (JHS)"). */
function stageHeading(index: number): string | null {
  const level = levels.value[index];
  if (!level) return null;
  const previous = levels.value[index - 1];
  if (index > 0 && previous?.stage === level.stage) return null;
  if (!level.stage) {
    return levels.value.some(item => item.stage)
      ? t("academics.levels.noStage")
      : null;
  }
  return stageName(current.value?.education_system ?? "custom", level.stage);
}

/** Shows the new order at once, then saves it. */
async function move(from: number, to: number) {
  if (!current.value || pending.value) return;
  const before = levels.value;
  const order = moveItem(before, from, to);
  const institutionId = current.value.id;
  data.value = { data: order };

  const result = await run(
    () => $fetch<{ data: EducationLevel[] }>("/api/academics/levels/reorder", {
      method: "POST",
      body: {
        institution_id: institutionId,
        ids: order.map(level => level.id),
      },
    }),
  );
  // The school may have been switched while saving.
  if (current.value?.id !== institutionId) return;
  data.value = result ?? { data: before };
}

async function remove(level: EducationLevel) {
  const confirmed = await confirm({
    type: "delete",
    title: t("academics.levels.deleteConfirm.title", { name: level.name }),
    description: t("academics.levels.deleteConfirm.description"),
    confirmLabel: t("common.delete"),
  });
  if (!confirmed) return;

  await optimistic(
    data,
    shown => ({
      ...shown,
      data: shown.data.filter(item => item.id !== level.id),
    }),
    () => $fetch(`/api/academics/levels/${level.id}`, { method: "DELETE" }),
    refresh,
  );
}

function actions(level: EducationLevel, index: number): DropdownMenuItem[][] {
  return [
    [
      {
        label: t("common.edit"),
        icon: "i-lucide-pencil",
        onSelect: () => openForm(level),
      },
      {
        label: t("common.moveUp"),
        icon: "i-lucide-arrow-up",
        disabled: index === 0,
        onSelect: () => move(index, index - 1),
      },
      {
        label: t("common.moveDown"),
        icon: "i-lucide-arrow-down",
        disabled: index === levels.value.length - 1,
        onSelect: () => move(index, index + 1),
      },
    ],
    [
      {
        label: t("common.delete"),
        icon: "i-lucide-trash-2",
        color: "error",
        onSelect: () => remove(level),
      },
    ],
  ];
}

function onSaved() {
  void refresh();
}
</script>

<template>
  <div class="space-y-4">
    <UPageCard
      :title="terms.levels"
      :description="t('academics.levels.description')"
      variant="naked"
      orientation="horizontal"
    >
      <div class="flex flex-wrap gap-2 lg:ms-auto">
        <SetupImportButton list="levels" />

        <UButton
          v-if="canManage && levels.length > 0"
          :label="t('academics.levels.add')"
          icon="i-lucide-plus"
          @click="openForm(null)"
        />
      </div>
    </UPageCard>

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="4"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('academics.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="levels.length === 0"
        key="empty"
        icon="i-lucide-layers"
        :title="t('academics.levels.empty.title', { levels: terms.levels.toLowerCase() })"
        :description="t('academics.levels.empty.description')"
        :actions="canManage
          ? [
            { label: t('academics.levels.useTemplate'), icon: 'i-lucide-list-plus', onClick: () => { setupOpen = true } },
            { label: t('academics.levels.add'), icon: 'i-lucide-plus', color: 'neutral', variant: 'outline', onClick: () => openForm(null) },
          ]
          : []"
        class="surface py-14"
      />

      <FormSortableList
        v-else
        key="list"
        as="ol"
        :disabled="!canManage || pending"
        class="surface divide-y divide-default overflow-hidden"
        @move="move"
      >
        <li
          v-for="(level, index) in levels"
          :key="level.id"
          data-sortable
          class="flex flex-wrap items-center gap-x-4"
        >
          <p
            v-if="stageHeading(index)"
            data-drag-hide
            class="w-full bg-muted px-5 py-2 text-xs font-semibold tracking-wide text-muted uppercase"
          >
            {{ stageHeading(index) }}
          </p>

          <div class="flex flex-1 items-center gap-4 px-5 py-3">
            <FormDragHandle
              v-if="canManage"
              :index="index"
              :count="levels.length"
              class="-mx-2"
              @move="move"
            />

            <span class="w-6 text-right text-sm tabular-nums text-dimmed">{{ index + 1 }}</span>

            <div class="min-w-0 flex-1">
              <p class="flex items-center gap-2 text-sm font-medium text-highlighted">
                <span class="truncate">{{ level.name }}</span>

                <UBadge
                  v-if="!level.is_active"
                  :label="t('academics.levels.hidden')"
                  color="neutral"
                  variant="subtle"
                  size="sm"
                />
              </p>

              <p class="text-xs text-muted">
                <span class="">{{ level.code }}</span>

                <template v-if="ages(level)">
                  <span class="mx-1.5 text-dimmed">·</span>{{ ages(level) }}
                </template>

                <template v-if="level.external_exam">
                  <span class="mx-1.5 text-dimmed">·</span>{{ t("academics.levels.exam", { exam: level.external_exam }) }}
                </template>
              </p>
            </div>

            <div
              v-if="canManage"
              class="flex items-center gap-0.5"
            >
              <UDropdownMenu
                :items="actions(level, index)"
                :content="{ align: 'end' }"
              >
                <UButton
                  icon="i-lucide-ellipsis"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  :aria-label="t('common.more')"
                />
              </UDropdownMenu>
            </div>
          </div>
        </li>
      </FormSortableList>
    </div>

    <AcademicsLevelSetup
      v-if="canManage && current"
      v-model:open="setupOpen"
      :institution="current"
      @saved="onSetUp"
    />

    <AcademicsLevelForm
      v-if="canManage && current"
      v-model:open="formOpen"
      :institution-id="current.id"
      :level="editing"
      :codes="levels.map(item => item.code)"
      :exams="levels.map(item => item.external_exam)"
      @saved="onSaved"
    />
  </div>
</template>
