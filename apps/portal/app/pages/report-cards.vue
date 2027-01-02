<script lang="ts" setup>
import type { ClassReportCards, Institution, ReportCardDesign, ReportCardPresetKey } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { REPORT_CARD_TEMPLATE_PRESETS } from "@athena/contracts";

/** Every report card of one class and term, one sheet each, to print or save as PDF. */
definePageMeta({
  layout: "document",
  middleware: ["auth", "permission"],
  permission: ["assessment.enter", "assessment.view", "assessment.manage"],
  pageTitle: "assessment.printAll.title",
});

const { t } = useI18n();
const route = useRoute();
const DEFAULT_TEMPLATE = "__school__";
const templateOverride = ref<string>(DEFAULT_TEMPLATE);

const templateItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("settings.reportCards.schoolDefault"),
    value: DEFAULT_TEMPLATE,
  },
  ...(Object.keys(REPORT_CARD_TEMPLATE_PRESETS) as ReportCardPresetKey[]).map(key => ({
    label: t(`settings.reportCards.templates.${key}.label`),
    value: key,
  })),
]);
const activeDesign = computed<ReportCardDesign | null>(() => {
  if (templateOverride.value === DEFAULT_TEMPLATE) return null;
  return REPORT_CARD_TEMPLATE_PRESETS[templateOverride.value as ReportCardPresetKey] ?? null;
});

function param(name: string): string | undefined {
  const value = route.query[name];
  return typeof value === "string" && value
    ? value
    : undefined;
}

const { data, status, error, refresh } = useFetch<{ data: ClassReportCards & { institution: Institution } }>("/api/assessment/reports/class", {
  method: "GET",
  key: () => `class-report-cards-${route.fullPath}`,
  query: computed(() => ({
    institution_id: param("school"),
    class_group_id: param("class"),
    academic_period_id: param("term"),
  })),
  lazy: true,
});
const result = computed(() => data.value?.data ?? null);
const loading = computed<boolean>(() => (status.value === "pending" || status.value === "idle") && !result.value);

/** Browsers offer the page title as the file name. */
const fileName = computed<string>(() => result.value
  ? `${result.value.class_name} ${result.value.period_name} ${result.value.year_name}`.replaceAll("/", "-")
  : t("assessment.printAll.title"));
useHead({
  title: fileName,
  titleTemplate: title => title ?? "",
});
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-6 print:max-w-none">
    <div class="flex flex-wrap items-center justify-between gap-3 print:hidden">
      <div>
        <h1 class="text-lg font-semibold tracking-tight text-highlighted">
          {{ result
            ? t("assessment.printAll.heading", { name: result.class_name, term: result.period_name })
            : t("assessment.printAll.title") }}
        </h1>

        <p class="text-sm text-muted">
          {{ result && result.cards.length > 0
            ? t("assessment.printAll.count", { count: result.cards.length }, result.cards.length)
            : t("fees.export.hint") }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <USelectMenu
          v-model="templateOverride"
          :items="templateItems"
          value-key="value"
          :aria-label="t('settings.reportCards.template')"
          class="w-44"
        />

        <AppPdfActions
          sheets=".report-card"
          :options="REPORT_CARD_PDF"
          :name="fileName"
          :disabled="!result || result.cards.length === 0"
        />
      </div>
    </div>

    <SettingsSkeleton
      v-if="loading"
      :rows="6"
    />

    <AppLoadError
      v-else-if="error"
      :title="t('assessment.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <AppEmpty
      v-else-if="!result || result.cards.length === 0"
      icon="i-lucide-award"
      :title="t(`assessment.printAll.${result?.visible === false ? 'hidden' : 'empty'}.title`)"
      :description="t(`assessment.printAll.${result?.visible === false ? 'hidden' : 'empty'}.description`)"
      class="surface py-16"
    />

    <template v-else>
      <UAlert
        v-if="result.status === 'draft'"
        color="warning"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        :title="t('assessment.printAll.draft')"
        class="print:hidden"
      />

      <div class="report-sheets light space-y-6 text-default print:space-y-0">
        <AssessmentReportCard
          v-for="card in result.cards"
          :key="card.learner.id"
          :card="card"
          :institution="result.institution"
          :design="activeDesign"
          preview
        />
      </div>
    </template>
  </div>
</template>
