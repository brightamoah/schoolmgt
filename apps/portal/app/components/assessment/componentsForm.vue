<script lang="ts" setup>
import type { AssessmentSetup, ComponentKind, EducationLevel } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { componentKindSchema } from "@athena/contracts";

const { institutionId, setup, levels } = defineProps<{
  institutionId: string;
  setup: AssessmentSetup;
  levels: EducationLevel[];
}>();

const emit = defineEmits<{
  saved: [setup: AssessmentSetup];
}>();

type Row = { key: number; id: string | null; name: string; kind: ComponentKind; weight: number };

const { t } = useI18n();
const confirmSave = useConfirmSave();
const terms = useAcademicTerms();
const { run, pending } = useApiAction();

let nextKey = 0;

/** Non-empty sentinel because Reka UI ComboboxItem rejects empty string values. */
const SCHOOL = "__school__";
const scope = ref<string>(SCHOOL);
const rows = ref<Row[]>([]);
const saved = ref<string>("[]");

const scopeItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("assessment.settings.components.school"),
    value: SCHOOL,
  },
  ...levels.map(level => ({
    label: setup.components.some(item => item.level_id === level.id)
      ? t("assessment.settings.components.levelOwn", { level: level.name })
      : level.name,
    value: level.id,
  })),
]);

const kindItems = computed<SelectMenuItem[]>(() =>
  componentKindSchema.options.map(value => ({
    label: t(`assessment.kinds.${value}`),
    value,
    icon: componentKindIcon[value],
  })));

function scopeRows(levelId: string | null): Row[] {
  return setup.components
    .filter(item => item.level_id === levelId)
    .sort((a, b) => a.sequence - b.sequence)
    .map(item => ({
      key: nextKey++,
      id: item.id,
      name: item.name,
      kind: item.kind,
      weight: item.weight,
    }));
}

function reset() {
  rows.value = scopeRows(scope.value === SCHOOL
    ? null
    : scope.value);
  saved.value = JSON.stringify(rows.value.map(({ key: _, ...row }) => row));
}

watch([
  scope,
  () => setup,
], reset, { immediate: true });

const total = computed<number>(() => rows.value.reduce((sum, row) => sum + (row.weight || 0), 0));
const dirty = computed<boolean>(() => JSON.stringify(rows.value.map(({ key: _, ...row }) => row)) !== saved.value);
useUnsavedChanges(() => dirty.value);
const valid = computed<boolean>(() =>
  (rows.value.length === 0 && scope.value !== SCHOOL)
  || (rows.value.length > 0 && total.value === 100 && rows.value.every(row => row.name.trim())));

/** A level without its own rows follows the school's structure. */
const followsSchool = computed<boolean>(() => scope.value !== SCHOOL && rows.value.length === 0);

function applyPreset(classShare: number) {
  rows.value = [
    {
      key: nextKey++,
      id: rows.value[0]?.id ?? null,
      name: t("assessment.settings.components.classScore"),
      kind: "class_work",
      weight: classShare,
    },
    {
      key: nextKey++,
      id: rows.value[1]?.id ?? null,
      name: t("assessment.settings.components.exam"),
      kind: "exam",
      weight: 100 - classShare,
    },
  ];
}

function customise() {
  rows.value = scopeRows(null).map(row => ({ ...row, id: null }));
  if (rows.value.length === 0) applyPreset(30);
}

function addRow() {
  rows.value = [
    ...rows.value,
    {
      key: nextKey++,
      id: null,
      name: "",
      kind: "test",
      weight: Math.max(0, 100 - total.value),
    },
  ];
}

function removeRow(key: number) {
  rows.value = rows.value.filter(row => row.key !== key);
}

async function save() {
  if (!(await confirmSave())) return;
  const result = await run(() => $fetch<{ data: AssessmentSetup }>("/api/assessment/components", {
    method: "PUT",
    body: {
      institution_id: institutionId,
      level_id: scope.value === SCHOOL
        ? null
        : scope.value,
      components: rows.value.map(row => ({
        id: row.id,
        name: row.name,
        kind: row.kind,
        weight: row.weight,
      })),
    },
  }));
  if (result) emit("saved", result.data);
}
</script>

<template>
  <div class="space-y-4">
    <UPageCard
      :title="t('assessment.settings.components.title')"
      :description="t('assessment.settings.components.description')"
      variant="naked"
      orientation="horizontal"
    >
      <UButton
        :label="t('common.save')"
        :loading="pending"
        :disabled="!dirty || !valid"
        class="w-fit lg:ms-auto"
        @click="save"
      />
    </UPageCard>

    <UPageCard variant="subtle">
      <div class="space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <USelectMenu
            v-model="scope"
            :items="scopeItems"
            value-key="value"
            :aria-label="terms.level"
            class="w-full sm:w-64"
          />

          <div
            v-if="!followsSchool"
            class="flex flex-wrap gap-2"
          >
            <UButton
              :label="t('assessment.settings.components.preset3070')"
              color="neutral"
              variant="outline"
              size="sm"
              @click="applyPreset(30)"
            />

            <UButton
              :label="t('assessment.settings.components.preset5050')"
              color="neutral"
              variant="outline"
              size="sm"
              @click="applyPreset(50)"
            />
          </div>
        </div>

        <div
          v-if="followsSchool"
          class="flex flex-wrap items-center justify-between gap-3"
        >
          <p class="text-sm text-muted">
            {{ t("assessment.settings.components.followsSchool") }}
          </p>

          <UButton
            :label="t('assessment.settings.components.customise')"
            icon="i-lucide-sliders-horizontal"
            color="neutral"
            variant="outline"
            size="sm"
            @click="customise"
          />
        </div>

        <template v-else>
          <AppEmpty
            v-if="rows.length === 0"
            size="sm"
            icon="i-lucide-list-plus"
            :title="t('assessment.settings.components.empty')"
            class="rounded-lg border border-dashed border-default py-6"
          />

          <FormSortableList
            class="space-y-2"
            @move="(from, to) => rows = moveItem(rows, from, to)"
          >
            <li
              v-for="(row, index) in rows"
              :key="row.key"
              data-sortable
              class="grid grid-cols-[2rem_1fr_2rem] items-center gap-2 border-b border-default pb-3 sm:grid-cols-[2rem_1fr_12rem_7rem_2rem] sm:border-0 sm:pb-0"
            >
              <FormDragHandle
                :index="index"
                :count="rows.length"
                @move="(from, to) => rows = moveItem(rows, from, to)"
              />

              <UInput
                v-model="row.name"
                :maxlength="60"
                :placeholder="t('assessment.settings.components.name')"
                :aria-label="t('assessment.settings.components.name')"
                class="w-full"
              />

              <div class="col-span-2 col-start-2 grid grid-cols-[1fr_6.5rem] gap-2 sm:contents">
                <USelectMenu
                  v-model="row.kind"
                  :items="kindItems"
                  value-key="value"
                  :aria-label="t('assessment.settings.components.kind')"
                  class="w-full"
                />

                <UInputNumber
                  v-model="row.weight"
                  :placeholder="t('placeholders.weight')"
                  :min="1"
                  :max="100"
                  :aria-label="t('assessment.settings.components.weight')"
                  :format-options="{ style: 'unit', unit: 'percent' }"
                  class="w-full"
                />
              </div>

              <UButton
                icon="i-lucide-trash-2"
                color="error"
                variant="ghost"
                size="sm"
                :aria-label="t('common.delete')"
                class="max-sm:col-start-3 max-sm:row-start-1"
                @click="removeRow(row.key)"
              />
            </li>
          </FormSortableList>

          <div class="flex flex-wrap items-center justify-between gap-3">
            <UButton
              :label="t('assessment.settings.components.add')"
              icon="i-lucide-plus"
              color="neutral"
              variant="outline"
              size="sm"
              :disabled="rows.length >= 12"
              @click="addRow"
            />

            <p
              class="text-sm font-medium tabular-nums"
              :class="total === 100 ? 'text-success' : 'text-warning'"
            >
              {{ t("assessment.settings.components.total", { total }) }}
            </p>
          </div>

          <UButton
            v-if="scope !== SCHOOL && rows.length > 0"
            :label="t('assessment.settings.components.useSchool')"
            color="neutral"
            variant="link"
            size="sm"
            class="px-0"
            @click="rows = []"
          />
        </template>
      </div>
    </UPageCard>
  </div>
</template>
