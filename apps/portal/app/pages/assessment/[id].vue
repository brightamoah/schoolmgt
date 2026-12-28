<script lang="ts" setup>
import type { Institution, MarkFlag, MarkSheet, SheetLearner } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import type { ImportedMark } from "~/utils/markSheet";
import { markFlagSchema } from "@athena/contracts";

const { institution } = defineProps<{
  institution: Institution;
}>();

definePageMeta({
  pageHeading: false,
});

type MarkDraft = {
  score: number | null;
  flag: MarkFlag | null;
  comment: string;
};

const { t, locale } = useI18n();
const confirm = useConfirm();
const localePath = useLocalePath();
const route = useRoute();
const { showResult } = useServerToast();
const terms = useAcademicTerms();

const assessmentId = computed<string>(() => String(route.params.id));

const { data, status: fetchStatus, error, refresh } = useFetch<{ data: MarkSheet }>(
  () => `/api/assessment/assessments/${assessmentId.value}/sheet`,
  {
    method: "GET",
    key: () => `assessment-sheet-${assessmentId.value}`,
    query: { institution_id: institution.id },
    lazy: true,
    getCachedData: getCachedFetchData,
  },
);

const sheet = ref<MarkSheet | null>(null);
const marks = ref<Record<string, MarkDraft>>({});
const snapshot = ref<string>("{}");
const search = ref<string>("");
const saving = ref<boolean>(false);
const publishing = ref<boolean>(false);
const errorMessage = ref<string>("");
const conflict = ref<boolean>(false);
const correctionOpen = ref<boolean>(false);
const correctionReason = ref<string>("");

function load(value: MarkSheet) {
  sheet.value = value;
  const next: Record<string, MarkDraft> = {};
  for (const learner of value.learners) {
    next[learner.learner_id] = {
      score: learner.score,
      flag: learner.flag,
      comment: learner.comment ?? "",
    };
  }
  marks.value = next;
  snapshot.value = JSON.stringify(next);
}

watch(() => data.value?.data, (value) => {
  if (value) load(value);
}, { immediate: true });

const loading = computed<boolean>(() => fetchStatus.value === "pending" && !sheet.value);
const editable = computed<boolean>(() => Boolean(sheet.value?.editable));
const published = computed<boolean>(() => sheet.value?.assessment.status === "published");
const dirty = computed<boolean>(() => JSON.stringify(marks.value) !== snapshot.value);
const maxScore = computed<number>(() => sheet.value?.assessment.max_score ?? 100);

const learners = computed<SheetLearner[]>(() => sheet.value?.learners ?? []);
const visibleLearners = computed<SheetLearner[]>(() => {
  const needle = search.value.trim().toLowerCase();
  if (!needle) return learners.value;
  return learners.value.filter(learner =>
    `${learnerFullName(learner)} ${learner.preferred_name ?? ""} ${learner.admission_number}`.toLowerCase().includes(needle));
});

function hasMark(draft: MarkDraft | undefined): boolean {
  return Boolean(draft && (draft.score !== null || draft.flag !== null));
}

const markedCount = computed<number>(() =>
  learners.value.filter(learner => hasMark(marks.value[learner.learner_id])).length);

const summary = computed(() => {
  const scores = learners.value.flatMap((learner) => {
    const score = marks.value[learner.learner_id]?.score;
    return score === null || score === undefined
      ? []
      : [score];
  });
  const percent = (value: number) => (value / maxScore.value) * 100;
  return {
    average: scores.length === 0
      ? null
      : percent(scores.reduce((sum, value) => sum + value, 0) / scores.length),
    highest: scores.length === 0
      ? null
      : percent(Math.max(...scores)),
    lowest: scores.length === 0
      ? null
      : percent(Math.min(...scores)),
  };
});

const NO_FLAG = "__none__";

const flagItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("assessment.sheet.noFlag"),
    value: NO_FLAG,
  },
  ...markFlagSchema.options.map(value => ({
    label: t(`assessment.flags.${value}`),
    value,
    icon: markFlagUi[value].icon,
  })),
]);

function update(learnerId: string, patch: Partial<MarkDraft>) {
  const current = marks.value[learnerId] ?? { score: null, flag: null, comment: "" };
  marks.value = {
    ...marks.value,
    [learnerId]: {
      ...current,
      ...patch,
    },
  };
}

/** A score clears the flag and a flag clears the score: a mark is one or the other. */
function setScore(learnerId: string, value: number | null | undefined) {
  update(learnerId, {
    score: value ?? null,
    ...(value === null || value === undefined
      ? {}
      : { flag: null }),
  });
}

function setFlag(learnerId: string, value: unknown) {
  const flag = typeof value === "string" && value && value !== NO_FLAG
    ? value as MarkFlag
    : null;
  update(learnerId, {
    flag,
    ...(flag
      ? { score: null }
      : {}),
  });
}

const importOpen = ref<boolean>(false);
/** Fills the sheet in; nothing is saved until the teacher does it. */
function fillIn(imported: ImportedMark[]) {
  const next = { ...marks.value };
  for (const { learnerId, score } of imported) {
    next[learnerId] = { comment: next[learnerId]?.comment ?? "", score, flag: null };
  }
  marks.value = next;
}

/** Enter moves to the next learner's score, like a spreadsheet. */
function focusNext(index: number) {
  const next = document.querySelector<HTMLInputElement>(`[data-score-index="${index + 1}"] input`);
  next?.focus();
  next?.select();
}

/** Marks whose score or flag changed on a published assessment: these need a reason. */
const changedCount = computed<number>(() => {
  const before = JSON.parse(snapshot.value) as Record<string, MarkDraft>;
  return Object.entries(marks.value).filter(([learnerId, mark]) => {
    const old = before[learnerId];
    return hasMark(old) && (old!.score !== mark.score || old!.flag !== mark.flag);
  }).length;
});

const backLink = computed(() => localePath({ path: "/assessment", query: route.query }));

const lockedMessage = computed<string>(() => {
  const reason = sheet.value?.locked_reason;
  return reason
    ? t(`assessment.sheet.locked.${reason}`)
    : "";
});

async function requestSave(publish: boolean) {
  errorMessage.value = "";
  if (published.value && changedCount.value > 0) {
    correctionReason.value = "";
    correctionOpen.value = true;
    return;
  }
  if (publish) {
    const confirmed = await confirm({
      icon: "i-lucide-send",
      title: t("confirm.marks.title"),
      description: t("confirm.marks.description"),
      confirmLabel: t("confirm.marks.action"),
    });
    if (!confirmed) return;
  }
  void save(publish, null);
}

async function save(publish: boolean, reason: string | null) {
  if (!sheet.value) return;
  saving.value = true;
  publishing.value = publish;
  errorMessage.value = "";
  conflict.value = false;
  try {
    const result = await $fetch<{ data: MarkSheet }>(`/api/assessment/assessments/${assessmentId.value}/sheet`, {
      method: "PUT",
      body: {
        institution_id: institution.id,
        version: sheet.value.version,
        publish,
        correction_reason: reason,
        marks: Object.entries(marks.value).map(([learnerId, mark]) => ({
          learner_id: learnerId,
          score: mark.score,
          flag: mark.flag,
          comment: mark.comment,
        })),
      },
    });
    load(result.data);
    correctionOpen.value = false;
    showResult(result);
  }
  catch (failure) {
    const code = (failure as { data?: { statusText?: string } }).data?.statusText;
    conflict.value = code === "MARKS_CHANGED";
    errorMessage.value = messageFromError(failure, t("assessment.sheet.saveError"));
    correctionOpen.value = false;
  }
  finally {
    saving.value = false;
    publishing.value = false;
  }
}

function confirmCorrection() {
  const reason = correctionReason.value.trim();
  if (reason) void save(false, reason);
}

async function reload() {
  conflict.value = false;
  errorMessage.value = "";
  await refresh();
}

function describeMark(score: number | null, flag: MarkFlag | null): string {
  if (flag) return t(`assessment.flags.${flag}`);
  return formatScore(score, locale.value, 2);
}

useUnsavedChanges(() => dirty.value && editable.value && !saving.value);
onBeforeRouteLeave(async () => {
  if (!dirty.value || !editable.value || saving.value) return true;
  return confirm({
    type: "warning",
    title: t("confirm.leave.title"),
    description: t("assessment.sheet.leaveWarning"),
    confirmLabel: t("confirm.leave.action"),
  });
});
</script>

<template>
  <div class="space-y-6">
    <UButton
      :label="t('assessment.sheet.back')"
      :to="backLink"
      icon="i-lucide-arrow-left"
      color="neutral"
      variant="ghost"
      class="-ms-2.5"
    />

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="6"
      />

      <AppLoadError
        v-else-if="error && !sheet"
        key="error"
        :title="t('assessment.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <div
        v-else-if="sheet"
        key="sheet"
        class="space-y-6"
      >
        <header class="flex flex-wrap items-end justify-between gap-4">
          <div class="space-y-1">
            <h1 class="flex flex-wrap items-center gap-3 type-app-title text-highlighted">
              {{ sheet.assessment.title }}
              <UBadge
                :label="t(`assessment.statuses.${sheet.assessment.status}`)"
                :color="published ? 'success' : 'neutral'"
                variant="subtle"
              />
            </h1>

            <p class="text-sm text-muted">
              {{ sheet.assessment.class_name }} · {{ sheet.assessment.course_name }} · {{ sheet.assessment.period_name }}
              <template v-if="sheet.assessment.held_on">
                · {{ formatDay(sheet.assessment.held_on, locale) }}
              </template>
            </p>
          </div>

          <dl class="flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <div>
              <dt class="text-muted">
                {{ t("assessment.sheet.component") }}
              </dt>

              <dd class="flex items-center gap-1.5 font-medium text-highlighted">
                <UIcon
                  :name="componentKindIcon[sheet.assessment.component_kind]"
                  class="size-4 text-primary"
                />
                {{ sheet.assessment.component_name }} ({{ sheet.assessment.component_weight }}%)
              </dd>
            </div>

            <div>
              <dt class="text-muted">
                {{ t("assessment.sheet.maxScore") }}
              </dt>

              <dd class="font-medium text-highlighted tabular-nums">
                {{ formatScore(maxScore, locale, 2) }}
              </dd>
            </div>
          </dl>
        </header>

        <UAlert
          v-if="!sheet.editable"
          color="neutral"
          variant="subtle"
          icon="i-lucide-lock"
          :title="lockedMessage"
        />

        <UAlert
          v-else-if="sheet.requires_reason"
          color="info"
          variant="subtle"
          icon="i-lucide-info"
          :title="t('assessment.sheet.publishedHint')"
        />

        <div v-auto-animate>
          <UAlert
            v-if="errorMessage"
            key="save-error"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="errorMessage"
            :actions="conflict
              ? [{ label: t('assessment.sheet.reload'), color: 'error', variant: 'outline', onClick: () => reload() }]
              : []"
          />
        </div>

        <AppEmpty
          v-if="learners.length === 0"
          icon="i-lucide-clipboard-list"
          :title="t('assessment.sheet.empty.title', { class: terms.class.toLowerCase() })"
          :description="t('assessment.sheet.empty.description')"
          class="surface py-16"
        />

        <template v-else>
          <div class="surface grid gap-6 rounded-xl p-5 sm:grid-cols-[1fr_auto] sm:items-center">
            <div class="space-y-2">
              <p class="text-sm text-muted">
                {{ t("assessment.sheet.progress", { marked: markedCount, total: learners.length }) }}
              </p>

              <UProgress
                :model-value="markedCount"
                :max="learners.length"
                :color="markedCount === learners.length ? 'success' : 'primary'"
              />
            </div>

            <dl class="grid grid-cols-3 gap-6 text-sm">
              <div
                v-for="item in (['average', 'highest', 'lowest'] as const)"
                :key="item"
                class="space-y-0.5"
              >
                <dt class="text-muted">
                  {{ t(`assessment.sheet.${item}`) }}
                </dt>

                <dd class="text-lg font-semibold text-highlighted tabular-nums">
                  {{ summary[item] === null ? "—" : `${formatScore(summary[item], locale)}%` }}
                </dd>
              </div>
            </dl>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3">
            <UInput
              v-model="search"
              icon="i-lucide-search"
              :placeholder="t('assessment.sheet.search')"
              :aria-label="t('assessment.sheet.search')"
              class="w-full sm:w-64"
            />

            <template v-if="editable">
              <UButton
                :label="t('assessment.import.action')"
                icon="i-lucide-file-spreadsheet"
                color="neutral"
                variant="outline"
                @click="importOpen = true"
              />

              <AssessmentMarksImport
                v-model:open="importOpen"
                :learners="learners"
                :max-score="maxScore"
                :title="`${sheet.assessment.class_name} ${sheet.assessment.title}`"
                @imported="fillIn"
              />
            </template>
          </div>

          <ul class="surface divide-y divide-default overflow-hidden rounded-xl">
            <li
              v-for="(learner, index) in visibleLearners"
              :key="learner.learner_id"
              class="grid items-center gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_9rem_11rem_minmax(0,14rem)] sm:px-5"
            >
              <div class="min-w-0">
                <p class="truncate font-medium text-highlighted">
                  {{ learnerDisplayName(learner) }}
                </p>

                <p class="flex flex-wrap items-center gap-2 text-sm text-muted">
                  {{ learner.admission_number }}
                  <UBadge
                    v-if="learner.learner_status !== 'active'"
                    :label="t(`learners.statuses.${learner.learner_status}`)"
                    color="neutral"
                    variant="subtle"
                    size="sm"
                  />
                </p>
              </div>

              <div class="grid grid-cols-2 gap-2 sm:contents">
                <UInputNumber
                  :data-score-index="index"
                  :model-value="marks[learner.learner_id]?.score ?? undefined"
                  :min="0"
                  :max="maxScore"
                  :step="0.5"
                  :increment="false"
                  :decrement="false"
                  :disabled="!editable"
                  :placeholder="`/ ${formatScore(maxScore, locale, 2)}`"
                  :aria-label="t('assessment.sheet.scoreFor', { name: learnerDisplayName(learner) })"
                  class="w-full"
                  @update:model-value="setScore(learner.learner_id, $event)"
                  @keydown.enter.prevent="focusNext(index)"
                />

                <USelectMenu
                  :model-value="marks[learner.learner_id]?.flag ?? NO_FLAG"
                  :items="flagItems"
                  value-key="value"
                  :search-input="false"
                  :disabled="!editable"
                  :aria-label="t('assessment.sheet.flagFor', { name: learnerDisplayName(learner) })"
                  class="w-full"
                  @update:model-value="setFlag(learner.learner_id, $event)"
                />
              </div>

              <UInput
                :model-value="marks[learner.learner_id]?.comment ?? ''"
                :placeholder="t('assessment.sheet.comment')"
                :aria-label="t('assessment.sheet.comment')"
                :maxlength="200"
                :disabled="!editable"
                class="w-full"
                @update:model-value="update(learner.learner_id, { comment: String($event ?? '') })"
              />
            </li>
          </ul>

          <p
            v-if="visibleLearners.length === 0"
            class="text-center text-sm text-muted"
          >
            {{ t("assessment.sheet.noMatch") }}
          </p>

          <div
            v-if="editable"
            class="surface sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-default px-4 py-3"
          >
            <p class="text-sm text-muted">
              {{ t("assessment.sheet.progress", { marked: markedCount, total: learners.length }) }}
              <span
                v-if="dirty"
                class="ms-2 font-medium text-warning"
              >{{ t("assessment.sheet.unsaved") }}</span>
            </p>

            <div class="flex flex-wrap items-center gap-2">
              <template v-if="!published">
                <UButton
                  :label="t('assessment.sheet.saveDraft')"
                  color="neutral"
                  variant="outline"
                  :loading="saving && !publishing"
                  :disabled="saving || !dirty"
                  @click="requestSave(false)"
                />

                <UButton
                  :label="t('assessment.sheet.publish')"
                  icon="i-lucide-send"
                  :loading="saving && publishing"
                  :disabled="saving || markedCount < learners.length"
                  @click="requestSave(true)"
                />
              </template>

              <UButton
                v-else
                :label="t('assessment.sheet.saveChanges')"
                icon="i-lucide-save"
                :loading="saving"
                :disabled="saving || !dirty"
                @click="requestSave(false)"
              />
            </div>
          </div>

          <UCollapsible
            v-if="sheet.corrections.length > 0"
            class="space-y-3"
          >
            <UButton
              :label="t('assessment.sheet.history', { count: sheet.corrections.length }, sheet.corrections.length)"
              icon="i-lucide-history"
              trailing-icon="i-lucide-chevron-down"
              color="neutral"
              variant="ghost"
            />

            <template #content>
              <ul class="surface divide-y divide-default rounded-xl text-sm">
                <li
                  v-for="(correction, index) in sheet.corrections"
                  :key="index"
                  class="space-y-1 px-4 py-3"
                >
                  <p class="text-highlighted">
                    {{ learnerDisplayName(learners.find(item => item.learner_id === correction.learner_id) ?? { first_name: '—', last_name: '' }) }}:
                    {{ describeMark(correction.from_score, correction.from_flag) }} → {{ describeMark(correction.to_score, correction.to_flag) }}
                  </p>

                  <p class="text-muted">
                    {{ correction.reason }} · {{ formatRelativeTime(correction.corrected_at, locale) }}
                  </p>
                </li>
              </ul>
            </template>
          </UCollapsible>
        </template>
      </div>
    </div>

    <UModal
      v-model:open="correctionOpen"
      :title="t('assessment.sheet.correction.title')"
      :description="t('assessment.sheet.correction.description', { count: changedCount }, changedCount)"
    >
      <template #body>
        <UForm
          :state="{ correctionReason }"
          class="space-y-4"
          @submit="confirmCorrection"
        >
          <UFormField
            :label="t('assessment.sheet.correction.reason')"
            name="correctionReason"
            required
          >
            <UTextarea
              v-model="correctionReason"
              :placeholder="t('placeholders.markCorrection')"
              :rows="3"
              :maxlength="300"
              autofocus
              class="w-full"
            />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton
              :label="t('common.cancel')"
              color="neutral"
              variant="ghost"
              @click="correctionOpen = false"
            />

            <UButton
              type="submit"
              :label="t('assessment.sheet.correction.confirm')"
              :loading="saving"
              :disabled="!correctionReason.trim()"
            />
          </div>
        </UForm>
      </template>
    </UModal>
  </div>
</template>
