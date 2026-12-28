<script lang="ts" setup>
import type {
  AcademicYearListResponse,
  FeeStructure,
  Institution,
  IssueFeesResult,
  IssueRecipient,
  LearnerAudienceInput,
} from "@athena/contracts";
import type { SelectMenuItem, TableColumn } from "@nuxt/ui";
import type { FeeLineDraft } from "~/utils/feeLines";
import { ISSUE_PREVIEW_LIMIT, localDate } from "@athena/contracts";

/**
 * Issues invoices to one learner, a class, some levels or the whole school, from fees that are already
 * set up or for something else. People see exactly who will be billed, and can leave learners out,
 * before anything is created.
 */
const { institution, structure = null } = defineProps<{
  institution: Institution;
  /** Fees to start from; people can still choose others. */
  structure?: FeeStructure | null;
}>();

const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>("open", { default: false });

/** Charges typed here instead of fees that are set up. */
const CUSTOM = "custom";

type State = {
  source: string;
  title: string;
  dueOn: string;
  lines: FeeLineDraft[];
  skipRepeated: boolean;
  audience: LearnerAudienceInput;
};

const { t, locale } = useI18n();
const money = useMoney(() => institution.currency);
const { run, pending } = useApiAction();
const today = computed<string>(() => localDate(institution.timezone));

function defaults(): State {
  return {
    source: structure?.id ?? CUSTOM,
    title: "",
    dueOn: today.value,
    lines: [
      newFeeLine(),
    ],
    skipRepeated: true,
    audience: {
      scope: "school",
      ids: [],
      residency: "all",
      excluded_ids: [],
    },
  };
}
const state = reactive<State>(defaults());
const preview = ref<IssueFeesResult | null>(null);
const leftOut = ref<Set<string>>(new Set());

watch(open, (value) => {
  if (!value) return;
  Object.assign(state, defaults());
  preview.value = null;
}, { immediate: true });

const { data: yearData } = useFetch<AcademicYearListResponse>("/api/academics/years", {
  method: "GET",
  key: () => `academic-years-${institution.id}`,
  query: { institution_id: institution.id },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const { data: structureData } = useFetch<{ data: FeeStructure[] }>("/api/fees/structures", {
  method: "GET",
  key: () => `fees-structures-${institution.id}-open`,
  query: { institution_id: institution.id },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const structures = computed<FeeStructure[]>(() => {
  const open = new Set((yearData.value?.data ?? []).filter(year => year.status !== "closed").map(year => year.id));
  const items = (structureData.value?.data ?? []).filter(item => open.has(item.academic_year_id));
  return structure && !items.some(item => item.id === structure.id)
    ? [structure, ...items]
    : items;
});
const sourceItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("fees.issueForm.custom"),
    value: CUSTOM,
  },
  ...structures.value.map(item => ({
    label: [item.name, item.period_name ?? t("fees.structures.wholeYear")].join(" · "),
    value: item.id,
  })),
]);
const chosen = computed<FeeStructure | null>(() => structures.value.find(item => item.id === state.source) ?? null);

const draft = useDraft<Omit<State, "audience"> & { audience: LearnerAudienceInput }>({
  name: () => structure
    ? null
    : `invoices:${institution.id}`,
  enabled: () => open.value,
  read: () => state.source === CUSTOM && (state.title.trim() || state.lines.some(line => line.amount))
    ? {
        ...toRaw(state),
      }
    : null,
  restore: value => Object.assign(state, value, {
    // Keys are only unique within one visit.
    lines: value.lines.map(line => ({ ...line, key: newFeeLine().key })),
  }),
});
function startOver() {
  draft.clear();
  Object.assign(state, defaults());
}

const canCheck = computed<boolean>(() =>
  (state.audience.scope === "school" || (state.audience.ids?.length ?? 0) > 0)
  && (state.source !== CUSTOM
    || (state.title.trim().length >= 2 && Boolean(state.dueOn) && feeLinesReady(state.lines))));

function send(dryRun: boolean) {
  const audience = {
    ...state.audience,
    excluded_ids: dryRun
      ? []
      : [...leftOut.value],
  };
  return state.source === CUSTOM
    ? $fetch<{ data: IssueFeesResult }>("/api/fees/invoices/bulk", {
        method: "POST",
        body: {
          institution_id: institution.id,
          audience,
          title: state.title,
          due_on: state.dueOn,
          lines: state.lines.map(line => ({
            category: line.category,
            description: line.description,
            audience: line.audience,
            amount_minor: line.amount,
          })),
          skip_repeated: state.skipRepeated,
          dry_run: dryRun,
        },
      })
    : $fetch<{ data: IssueFeesResult }>(`/api/fees/structures/${state.source}/issue`, {
        method: "POST",
        body: { institution_id: institution.id, audience, dry_run: dryRun },
      });
}

async function check() {
  if (!canCheck.value) return;
  const result = await run(() => send(true));
  if (!result) return;
  leftOut.value = new Set();
  preview.value = result.data;
}

const due = computed<IssueRecipient[]>(() =>
  (preview.value?.recipients ?? []).filter(item => item.status === "due"));
/** Learners this will bill once those left out by hand are taken off. */
const count = computed<number>(() => (preview.value?.issued ?? 0) - leftOut.value.size);
const total = computed<number>(() => (preview.value?.total_minor ?? 0)
  - due.value.filter(item => leftOut.value.has(item.id)).reduce((sum, item) => sum + item.total_minor, 0));
const facts = computed(() => [
  {
    key: "count",
    value: String(count.value),
  },
  {
    key: "total",
    value: money(total.value),
  },
  {
    key: "already",
    value: String(preview.value?.already_billed ?? 0),
  },
  {
    key: "none",
    value: String(preview.value?.not_applicable ?? 0),
  },
]);

const selection = computed<Record<string, boolean>>({
  get: () => Object.fromEntries(due.value.filter(item => !leftOut.value.has(item.id)).map(item => [item.id, true])),
  set: (value) => {
    leftOut.value = new Set(due.value.filter(item => !value[item.id]).map(item => item.id));
  },
});
const columns = computed<TableColumn<IssueRecipient>[]>(() => [
  createSelectColumn<IssueRecipient>({
    all: t("common.table.selectAll"),
    one: item => t("common.table.selectOne", { name: item.name }),
  }),
  {
    id: "learner",
    header: t("fees.learner"),
  },
  {
    accessorKey: "class_name",
    header: t("fees.issueForm.class"),
  },
  {
    id: "amount",
    header: t("fees.amount"),
  },
]);

async function issue() {
  const result = await run(() => send(false));
  if (!result) return;
  draft.clear();
  open.value = false;
  emit("saved");
}
</script>

<template>
  <FormDraftNotice
    v-if="!open && draft.stored.value"
    :title="t('drafts.invoices')"
    @resume="open = true"
    @discard="draft.clear()"
  />

  <UModal
    v-model:open="open"
    :title="preview ? t('fees.issueForm.checkTitle') : t('fees.issueForm.title')"
    :description="preview ? t('fees.issueForm.checkDescription') : t('fees.issueForm.description')"
    :ui="{ content: 'sm:max-w-3xl' }"
  >
    <template #body>
      <UForm
        v-if="!preview"
        :state="state"
        class="space-y-6"
        @submit="check"
      >
        <LearnersAudiencePicker
          v-model="state.audience"
          :institution="institution"
        />

        <UFormField
          :label="t('fees.issueForm.what')"
          name="source"
          required
        >
          <USelectMenu
            v-model="state.source"
            :items="sourceItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <div
          v-if="chosen"
          class="space-y-2"
        >
          <dl class="divide-y divide-default border-y border-default text-sm">
            <div
              v-for="(line, index) in chosen.lines"
              :key="index"
              class="flex justify-between gap-4 py-2"
            >
              <dt>
                {{ line.description }}
                <span
                  v-if="line.audience !== 'all'"
                  class="text-muted"
                >· {{ t(`fees.audiences.${line.audience}`) }}</span>
              </dt>

              <dd class="tabular-nums text-highlighted">
                {{ money(line.amount_minor) }}
              </dd>
            </div>
          </dl>

          <p class="text-sm text-muted">
            {{ t("fees.dueOn", { date: formatDay(chosen.due_on, locale) }) }} · {{ t("fees.issueForm.locks") }}
          </p>
        </div>

        <template v-else>
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField
              :label="t('fees.invoice.title')"
              name="title"
              required
            >
              <UInput
                v-model="state.title"
                :maxlength="80"
                :placeholder="t('fees.invoice.titlePlaceholder')"
                class="w-full"
              />
            </UFormField>

            <UFormField
              :label="t('fees.due')"
              name="dueOn"
              required
            >
              <FormDatePicker
                v-model="state.dueOn"
                :min="today"
                :aria-label="t('fees.due')"
              />
            </UFormField>
          </div>

          <UFormField
            :label="t('fees.lines.title')"
            name="lines"
            required
          >
            <FeesLinesEditor
              v-model="state.lines"
              :currency="institution.currency"
              :audience="Boolean(institution.boarding && institution.boarding !== 'day')"
            />
          </UFormField>

          <USwitch
            v-model="state.skipRepeated"
            :label="t('fees.issueForm.skipRepeated')"
            :description="t('fees.issueForm.skipRepeatedHint')"
          />
        </template>

        <div class="flex flex-wrap items-center justify-end gap-2 border-t border-default pt-4">
          <FormDraftStatus
            :status="draft.status.value"
            class="me-auto"
            @discard="startOver"
          />

          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t('fees.issueForm.check')"
            trailing-icon="i-lucide-arrow-right"
            :loading="pending"
            :disabled="!canCheck"
          />
        </div>
      </UForm>

      <div
        v-else
        class="space-y-5"
      >
        <dl class="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div
            v-for="fact in facts"
            :key="fact.key"
            class="space-y-1"
          >
            <dt class="text-sm text-muted">
              {{ t(`fees.issueForm.facts.${fact.key}`) }}
            </dt>

            <dd class="text-xl font-semibold tabular-nums text-highlighted">
              {{ fact.value }}
            </dd>
          </div>
        </dl>

        <AppEmpty
          v-if="preview.issued === 0"
          icon="i-lucide-wallet"
          :title="t('fees.issue.nobodyTitle')"
          :description="t(preview.already_billed > 0 ? 'fees.issueForm.allBilled' : 'fees.issueForm.nobody')"
          class="py-8"
        />

        <AppDataTable
          v-else
          v-model:row-selection="selection"
          :data="due"
          :columns="columns"
          :get-row-id="(item: IssueRecipient) => item.id"
        >
          <template #learner-cell="{ row }">
            <span class="block font-medium text-highlighted">{{ row.original.name }}</span>

            <span class="text-xs text-muted">{{ row.original.admission_number }}</span>
          </template>

          <template #class_name-cell="{ row }">
            {{ row.original.class_name ?? t("learners.notPlaced") }}
          </template>

          <template #amount-cell="{ row }">
            <span class="tabular-nums">{{ money(row.original.total_minor) }}</span>
          </template>
        </AppDataTable>

        <p
          v-if="preview.issued > due.length"
          class="text-sm text-muted"
        >
          {{ t("fees.issueForm.listLimit", { shown: ISSUE_PREVIEW_LIMIT }) }}
        </p>

        <div class="flex flex-wrap justify-end gap-2 border-t border-default pt-4">
          <UButton
            :label="t('common.back')"
            icon="i-lucide-arrow-left"
            color="neutral"
            variant="ghost"
            class="me-auto"
            :disabled="pending"
            @click="preview = null"
          />

          <UButton
            :label="t('fees.issueForm.issue', { count }, count)"
            icon="i-lucide-send"
            :loading="pending"
            :disabled="count === 0"
            @click="issue"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>
