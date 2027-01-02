<script lang="ts" setup>
import type {
  Institution,
  ReportCardDesign,
  ReportCardHeaderStyle,
  ReportCardPresetKey,
  ReportCardSectionId,
  ReportCardTableStyle,
  ReportCardTemplate,
} from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import {
  DEFAULT_REPORT_CARD_DESIGN,
  normalizeReportCardDesign,
  REPORT_CARD_TEMPLATE_PRESETS,
  reportCardHeaderStyleSchema,
  reportCardTableStyleSchema,
  reportCardTemplateSchema,
} from "@athena/contracts";

const { institution, design } = defineProps<{
  institution: Institution;
  design: ReportCardDesign;
}>();

const emit = defineEmits<{
  saved: [design: ReportCardDesign];
}>();

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { showResult } = useServerToast();

function cloneDesign(value: ReportCardDesign): ReportCardDesign {
  const normalized = normalizeReportCardDesign(value);
  return {
    ...normalized,
    sections: normalized.sections.map(item => ({ ...item })),
  };
}

const state = reactive<ReportCardDesign>(cloneDesign(design));
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");

watch(() => design, (value) => {
  Object.assign(state, cloneDesign(value));
});

const current = computed<ReportCardDesign>(() => normalizeReportCardDesign(state));
const baseline = computed<ReportCardDesign>(() => normalizeReportCardDesign(design));
const changed = computed<boolean>(() => JSON.stringify(current.value) !== JSON.stringify(baseline.value));
const isDefault = computed<boolean>(() =>
  JSON.stringify(current.value) === JSON.stringify(normalizeReportCardDesign(DEFAULT_REPORT_CARD_DESIGN)),
);
useUnsavedChanges(() => changed.value);

const templateCards = computed(() =>
  reportCardTemplateSchema.options.map((key) => {
    const preset = key === "custom"
      ? null
      : REPORT_CARD_TEMPLATE_PRESETS[key];
    return {
      key,
      label: t(`settings.reportCards.templates.${key}.label`),
      description: t(`settings.reportCards.templates.${key}.description`),
      accent: preset?.accent_color ?? null,
      secondary: preset?.secondary_color ?? null,
    };
  }),
);

const headerStyleItems = computed<SelectMenuItem[]>(() =>
  reportCardHeaderStyleSchema.options.map(value => ({
    label: t(`settings.reportCards.headers.${value}`),
    value,
  })),
);

const tableStyleItems = computed<SelectMenuItem[]>(() =>
  reportCardTableStyleSchema.options.map(value => ({
    label: t(`settings.reportCards.tables.${value}`),
    value,
  })),
);

const switches = [
  "show_logo",
  "show_photo",
  "show_watermark",
  "show_contact",
  "show_signatures",
  "alternating_rows",
] as const;

const sectionIcons: Record<ReportCardSectionId, string> = {
  student_info: "i-lucide-id-card",
  subjects_table: "i-lucide-table-2",
  summary: "i-lucide-bar-chart-horizontal",
  performance_chart: "i-lucide-chart-column",
  grading_scale: "i-lucide-award",
  behaviour: "i-lucide-heart-handshake",
  remarks: "i-lucide-message-square-text",
};

function selectTemplate(key: ReportCardTemplate) {
  if (key === "custom") {
    state.template = "custom";
    return;
  }
  const preset = REPORT_CARD_TEMPLATE_PRESETS[key as ReportCardPresetKey];
  Object.assign(state, cloneDesign({
    ...preset,
    heading: state.heading,
  }));
}

function updateHeaderStyle(value: ReportCardHeaderStyle) {
  state.header_style = value;
  state.template = "custom";
}

function updateTableStyle(value: ReportCardTableStyle) {
  state.table_style = value;
  state.template = "custom";
}

function moveSection(from: number, to: number) {
  if (from === to || from < 0 || to < 0 || from >= state.sections.length || to >= state.sections.length) return;
  const next = [...state.sections];
  const [moved] = next.splice(from, 1);
  if (!moved) return;
  next.splice(to, 0, moved);
  state.sections = next;
  state.template = "custom";
}

function toggleSection(index: number, visible: boolean) {
  const item = state.sections[index];
  if (!item) return;
  // Always keep at least one visible section on the sheet.
  if (!visible && state.sections.filter(entry => entry.visible).length <= 1) return;
  item.visible = visible;
  state.template = "custom";
}

const sample = computed(() => buildSampleReportCard(institution, current.value));

function useDefault() {
  Object.assign(state, cloneDesign(DEFAULT_REPORT_CARD_DESIGN));
}

async function submit() {
  if (!(await confirmSave())) return;
  pending.value = true;
  errorMessage.value = "";
  try {
    const result = await $fetch<{ data: ReportCardDesign }>("/api/assessment/report-design", {
      method: "PUT",
      body: { ...current.value, institution_id: institution.id },
    });
    emit("saved", result.data);
    showResult(result);
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("settings.reportCards.saveError"));
  }
  finally {
    pending.value = false;
  }
}
</script>

<template>
  <UForm
    :state="state"
    class="@container space-y-4"
    @submit="submit"
  >
    <UPageCard
      :title="t('settings.reportCards.title')"
      :description="t('settings.reportCards.description', { school: institution.name })"
      variant="naked"
      orientation="horizontal"
    >
      <div class="flex flex-wrap gap-2 lg:ms-auto">
        <UButton
          :label="t('settings.invoices.useDefault')"
          color="neutral"
          variant="outline"
          :disabled="isDefault"
          @click="useDefault"
        />

        <UButton
          type="submit"
          :label="t('common.save')"
          :loading="pending"
          :disabled="!changed"
        />
      </div>
    </UPageCard>

    <div v-auto-animate>
      <UAlert
        v-if="errorMessage"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="errorMessage"
      />
    </div>

    <div class="grid grid-cols-1 items-start gap-6 @2xl:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] @4xl:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
      <div class="space-y-5">
        <UPageCard
          variant="subtle"
          :ui="{ container: 'gap-5' }"
        >
          <UFormField
            :label="t('settings.reportCards.template')"
            name="template"
            required
          >
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <UButton
                v-for="item in templateCards"
                :key="item.key"
                color="neutral"
                variant="ghost"
                :aria-pressed="state.template === item.key"
                class="h-auto flex-col items-start justify-start gap-1.5 rounded-lg border p-3 text-left transition-colors"
                :class="state.template === item.key
                  ? 'border-primary bg-primary/8 hover:bg-primary/10'
                  : 'border-default bg-default hover:bg-muted/50'"
                @click="selectTemplate(item.key)"
              >
                <div class="flex w-full items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-highlighted">
                    {{ item.label }}
                  </span>

                  <div
                    v-if="item.accent"
                    class="flex shrink-0 items-center gap-1"
                  >
                    <span
                      class="size-2.5 rounded-full ring-1 ring-default"
                      :style="{ backgroundColor: item.accent }"
                    />

                    <span
                      v-if="item.secondary"
                      class="size-2.5 rounded-full ring-1 ring-default"
                      :style="{ backgroundColor: item.secondary }"
                    />
                  </div>

                  <UIcon
                    v-else
                    name="i-lucide-sliders-horizontal"
                    class="size-3.5 shrink-0 text-primary"
                  />
                </div>

                <span class="line-clamp-2 text-[11px] leading-snug text-muted">
                  {{ item.description }}
                </span>
              </UButton>
            </div>
          </UFormField>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField
              :label="t('settings.reportCards.headerStyle')"
              name="header_style"
            >
              <USelectMenu
                :model-value="state.header_style"
                :items="headerStyleItems"
                value-key="value"
                class="w-full"
                @update:model-value="updateHeaderStyle($event as ReportCardHeaderStyle)"
              />
            </UFormField>

            <UFormField
              :label="t('settings.reportCards.tableStyle')"
              name="table_style"
            >
              <USelectMenu
                :model-value="state.table_style"
                :items="tableStyleItems"
                value-key="value"
                class="w-full"
                @update:model-value="updateTableStyle($event as ReportCardTableStyle)"
              />
            </UFormField>
          </div>

          <UFormField
            :label="t('settings.reportCards.accentColor')"
            name="accent_color"
          >
            <FormColorField
              v-model="state.accent_color"
              fallback="var(--ui-primary)"
              :fallback-label="t('settings.invoices.schoolColour')"
            />
          </UFormField>

          <UFormField
            :label="t('settings.reportCards.secondaryColor')"
            name="secondary_color"
          >
            <FormColorField
              v-model="state.secondary_color"
              fallback="#b78828"
              :fallback-label="t('settings.reportCards.defaultGold')"
            />
          </UFormField>

          <UFormField
            :label="t('settings.reportCards.heading')"
            name="heading"
          >
            <UInput
              :model-value="state.heading ?? ''"
              :maxlength="60"
              :placeholder="t('assessment.report.heading')"
              class="w-full"
              @update:model-value="state.heading = String($event)"
            />
          </UFormField>

          <div class="space-y-3 border-t border-default pt-4">
            <USwitch
              v-for="key in switches"
              :key="key"
              v-model="state[key]"
              :label="t(`settings.reportCards.options.${key}`)"
            />
          </div>
        </UPageCard>

        <UPageCard
          variant="subtle"
          :ui="{ container: 'gap-3' }"
        >
          <div class="space-y-0.5">
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t("settings.reportCards.sectionsTitle") }}
            </h3>

            <p class="text-xs text-muted">
              {{ t("settings.reportCards.sectionsHint") }}
            </p>
          </div>

          <FormSortableList
            class="space-y-2"
            @move="moveSection"
          >
            <li
              v-for="(section, index) in state.sections"
              :key="section.id"
              data-sortable
              class="flex items-center justify-between gap-2 rounded-lg border border-default bg-default px-2.5 py-2"
            >
              <div class="flex min-w-0 items-center gap-2">
                <FormDragHandle
                  :index="index"
                  :count="state.sections.length"
                  size="xs"
                  @move="moveSection"
                />

                <UIcon
                  :name="sectionIcons[section.id]"
                  class="size-4 shrink-0 text-primary"
                />

                <span
                  class="truncate text-sm font-medium"
                  :class="section.visible ? 'text-highlighted' : 'text-dimmed line-through'"
                >
                  {{ t(`settings.reportCards.sections.${section.id}`) }}
                </span>
              </div>

              <USwitch
                :model-value="section.visible"
                :aria-label="t(`settings.reportCards.sections.${section.id}`)"
                size="sm"
                @update:model-value="toggleSection(index, Boolean($event))"
              />
            </li>
          </FormSortableList>
        </UPageCard>
      </div>

      <section class="space-y-3 @2xl:sticky @2xl:top-0">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-sm font-medium text-muted">
            {{ t("settings.invoices.preview") }}
          </h3>

          <UBadge
            :label="t(`settings.reportCards.templates.${state.template}.label`)"
            color="primary"
            variant="subtle"
            size="sm"
          />
        </div>

        <FeesSheetFrame paper="a4">
          <AssessmentReportCard
            :card="sample"
            :institution="institution"
            :design="current"
            preview
          />
        </FeesSheetFrame>
      </section>
    </div>
  </UForm>
</template>
