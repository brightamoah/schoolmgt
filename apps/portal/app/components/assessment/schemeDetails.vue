<script lang="ts" setup>
import type { GradeBand, GradingScheme } from "@athena/contracts";
import type { TableColumn } from "@nuxt/ui";
import { UButton } from "#components";

const { scheme, isDefault = false, levels = [] } = defineProps<{
  scheme: GradingScheme;
  isDefault?: boolean;
  levels?: string[];
}>();

const emit = defineEmits<{
  edit: [];
  remove: [];
}>();

const open = defineModel<boolean>("open", { default: false });
const { t, locale } = useI18n();
const { isMobile } = useScreen();

const bands = computed<GradeBand[]>(() => [...scheme.bands].sort((a, b) => b.min_score - a.min_score));
const passMark = computed<number | null>(() => gradePassMark(scheme.bands));
const facts = computed<string>(() => [
  t("assessment.settings.schemes.gradeCount", { count: bands.value.length }, bands.value.length),
  passMark.value === null
    ? t("assessment.settings.schemes.noPass")
    : t("assessment.settings.schemes.passFrom", {
        score: formatScore(passMark.value, locale.value, 2),
      }),
].join(" · "));

const columns = computed<TableColumn<GradeBand>[]>(() => [
  {
    accessorKey: "grade",
    header: createSortableHeader(t("assessment.settings.schemes.grade"), UButton, { size: "sm" }),
    cell: ({ row }) => h("span", { class: "text-base font-semibold text-highlighted" }, row.original.grade),
  },
  {
    accessorKey: "min_score",
    header: createSortableHeader(t("assessment.settings.schemes.score"), UButton, { size: "sm" }),
    cell: ({ row }) => h(
      "span",
      { class: "whitespace-nowrap text-default tabular-nums" },
      `${formatScore(row.original.min_score, locale.value, 2)}–${formatScore(row.original.max_score, locale.value, 2)}`,
    ),
  },
  ...(bands.value.some(band => band.grade_point !== null)
    ? [
        {
          accessorKey: "grade_point",
          header: createSortableHeader<GradeBand>(t("assessment.settings.schemes.point"), UButton, { size: "sm" }),
          cell: ({ row }) => h(
            "span",
            { class: "text-default tabular-nums" },
            row.original.grade_point === null
              ? "—"
              : formatScore(row.original.grade_point, locale.value, 2),
          ),
        } satisfies TableColumn<GradeBand>,
      ]
    : []),
  {
    accessorKey: "remark",
    header: t("assessment.settings.schemes.remark"),
    cell: ({ row }) => h("span", {
      class: row.original.is_pass
        ? "text-default"
        : "font-medium text-error",
    }, row.original.remark || t(`assessment.settings.schemes.${row.original.is_pass
      ? "pass"
      : "fail"}`)),
  },
]);

/** The panel closes first, so the form or the question is not stacked on top of it. */
function leave(action: "edit" | "remove") {
  open.value = false;
  if (action === "edit") emit("edit");
  else emit("remove");
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="scheme.name"
    :description="facts"
    :ui="{ content: 'max-w-lg', footer: 'justify-end' }"
  >
    <template #body>
      <div class="space-y-6">
        <AssessmentSchemeBadges
          :scheme="scheme"
          :is-default="isDefault"
          :levels="levels"
        />

        <AssessmentGradeScale :bands="scheme.bands" />

        <ul
          v-if="isMobile"
          class="surface divide-y divide-default overflow-hidden"
        >
          <li
            v-for="band in bands"
            :key="band.grade"
            class="flex items-center justify-between gap-3 px-4 py-3 text-sm"
          >
            <div class="flex items-baseline gap-3">
              <span class="min-w-8 text-base font-semibold text-highlighted">
                {{ band.grade }}
              </span>

              <span class="text-default tabular-nums">
                {{ formatScore(band.min_score, locale, 2) }}–{{ formatScore(band.max_score, locale, 2) }}
              </span>

              <span
                v-if="band.grade_point !== null"
                class="text-xs text-muted tabular-nums"
              >
                ({{ formatScore(band.grade_point, locale, 2) }})
              </span>
            </div>

            <span
              class="shrink-0 text-end"
              :class="band.is_pass ? 'text-muted' : 'font-medium text-error'"
            >
              {{ band.remark || t(`assessment.settings.schemes.${band.is_pass ? "pass" : "fail"}`) }}
            </span>
          </li>
        </ul>

        <UTable
          v-else
          :data="bands"
          :columns="columns"
          class="surface"
          :ui="{
            base: 'table-fixed border-collapse',
            thead: '[&>tr]:bg-elevated/50 [&>tr]:after:content-none',
            th: 'border-b border-muted px-4 py-2.5 text-start text-xs font-semibold text-muted',
            td: 'border-b border-muted/60 px-4 py-2.5 text-sm whitespace-normal',
          }"
        />
      </div>
    </template>

    <template #footer>
      <UButton
        :label="t('common.delete')"
        icon="i-lucide-trash-2"
        color="error"
        variant="ghost"
        :disabled="scheme.locked"
        @click="leave('remove')"
      />

      <UButton
        :label="t('common.edit')"
        icon="i-lucide-pencil"
        @click="leave('edit')"
      />
    </template>
  </USlideover>
</template>
