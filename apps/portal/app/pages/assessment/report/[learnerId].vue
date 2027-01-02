<script lang="ts" setup>
import type { Institution, ReportCard, ReportCardDesign, ReportCardPresetKey, ReportRemarks } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { REPORT_CARD_TEMPLATE_PRESETS } from "@athena/contracts";

const { institution } = defineProps<{
  institution: Institution;
}>();

definePageMeta({
  pageHeading: false,
});

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const router = useRouter();
const { can } = usePermissions();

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

const learnerId = computed<string>(() => String(route.params.learnerId));
const term = computed<string | undefined>({
  get: () => (typeof route.query.term === "string" && route.query.term) || undefined,
  set: value => void router.replace({
    query: { ...route.query, term: value || undefined },
  }),
});

const { data, status, error, refresh } = useCachedFetch<{ data: ReportCard }>(
  () => `/api/assessment/reports/${learnerId.value}`,
  {
    key: () => `assessment-report-${learnerId.value}-${term.value ?? "default"}`,
    query: { institution_id: institution.id, academic_period_id: term },
  },
);

const card = computed<ReportCard | null>(() => data.value?.data ?? null);
const loading = computed<boolean>(() => status.value === "pending" && !card.value);
const remarksOpen = ref<boolean>(false);

const periodItems = computed<SelectMenuItem[]>(() =>
  (card.value?.periods ?? []).map(period => ({
    label: period.published
      ? period.name
      : `${period.name} · ${t("assessment.report.notPublishedShort")}`,
    value: period.id,
  })));

const backLink = computed(() =>
  localePath({
    path: "/assessment/results",
    query: { term: term.value ?? card.value?.period?.id, class: route.query.class },
  }));

function onRemarksSaved(remarks: ReportRemarks) {
  if (data.value) {
    data.value = {
      data: { ...data.value.data, remarks },
    };
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3 print:hidden">
      <UButton
        :label="t('assessment.report.back')"
        :to="backLink"
        icon="i-lucide-arrow-left"
        color="neutral"
        variant="ghost"
        class="-ms-2.5"
      />

      <div
        v-if="card"
        class="flex flex-wrap items-center gap-2"
      >
        <USelectMenu
          v-if="periodItems.length > 0"
          :model-value="card.period?.id"
          :items="periodItems"
          value-key="value"
          :aria-label="t('assessment.report.term')"
          class="w-full sm:w-52"
          @update:model-value="term = $event as string"
        />

        <USelectMenu
          v-model="templateOverride"
          :items="templateItems"
          value-key="value"
          :aria-label="t('settings.reportCards.template')"
          class="w-full sm:w-44"
        />

        <UButton
          v-if="can('assessment.manage')"
          :label="t('settings.reportCards.customize')"
          :to="localePath('/settings/report-cards')"
          icon="i-lucide-sliders-horizontal"
          color="neutral"
          variant="outline"
        />

        <UButton
          v-if="card.can_edit_remarks && card.period"
          :label="t('assessment.report.editRemarks')"
          icon="i-lucide-message-square-text"
          color="neutral"
          variant="outline"
          @click="remarksOpen = true"
        />

        <AppPdfActions
          sheets=".report-card"
          :options="REPORT_CARD_PDF"
          :name="[learnerFullName(card.learner), card.period?.name].filter(Boolean).join(' ')"
          :disabled="card.subjects.length === 0"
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
        :title="t('assessment.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="card && (card.status === 'not_published' || card.status === 'no_class')"
        key="unavailable"
        icon="i-lucide-award"
        :title="t(`assessment.report.unavailable.${card.status}.title`)"
        :description="t(`assessment.report.unavailable.${card.status}.description`)"
        class="surface py-16"
      />

      <AssessmentReportCard
        v-else-if="card"
        key="card"
        :card="card"
        :institution="institution"
        :design="activeDesign"
      />
    </div>

    <AssessmentRemarksForm
      v-if="card?.period && card.can_edit_remarks"
      v-model:open="remarksOpen"
      :institution-id="institution.id"
      :learner-id="learnerId"
      :period-id="card.period.id"
      :remarks="card.remarks"
      :can-edit-head="card.can_edit_head_remark"
      @saved="onRemarksSaved"
    />
  </div>
</template>
