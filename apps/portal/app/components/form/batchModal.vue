<script lang="ts" setup>
import type { BatchField, BatchProblem, BatchRow, BatchValue } from "~/utils/batchRows";
import { MAX_NEW_ITEMS } from "@athena/contracts";

/** Adds several entries at once, one per row. Nuxt UI has no editable table. */
const { title, fields, draft: draftName, taken = [], pending = false, disabled = false, submitLabel = "" } = defineProps<{
  title: string;
  /** Where unfinished rows are kept, such as `courses:<school id>`. */
  draft: string;
  fields: BatchField[];
  /** Codes already used, so a clash shows before saving. */
  taken?: string[];
  pending?: boolean;
  disabled?: boolean;
  /** The words on the button, when "Add" does not fit. */
  submitLabel?: string;
}>();

const emit = defineEmits<{
  save: [rows: Record<string, BatchValue>[]];
}>();

defineSlots<{
  /** Choices that apply to every row. */
  shared?: () => unknown;
}>();

const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const rows = ref<BatchRow[]>([]);
const checked = ref<boolean>(false);
const list = useTemplateRef<HTMLElement>("list");
let nextKey = 0;

function newRow(): BatchRow {
  nextKey += 1;
  return {
    key: nextKey,
    values: Object.fromEntries(fields.map(field => [
      field.key,
      field.initial ?? (field.type === "number"
        ? null
        : ""),
    ])),
  };
}

watch(open, (value) => {
  if (!value) return;
  checked.value = false;
  rows.value = [
    newRow(),
    newRow(),
    newRow(),
  ];
}, { immediate: true });

const filled = computed<BatchRow[]>(() => rows.value.filter(row => !isBlankRow(row, fields)));
const problems = computed<Record<number, Record<string, BatchProblem>>>(() =>
  batchProblems(filled.value, fields, taken));
const columns = computed<string>(() =>
  [
    ...fields.map(field => field.width ?? "minmax(0,1fr)"),
    "2rem",
  ].join(" "));

/** Rows someone typed and has not saved; they come back when the form opens again. */
const draft = useDraft<Record<string, BatchValue>[]>({
  name: () => draftName,
  enabled: () => open.value,
  read: () => filled.value.length > 0
    ? filled.value.map(row => row.values)
    : null,
  restore: (values) => {
    rows.value = [
      ...values.slice(0, MAX_NEW_ITEMS).map((value) => {
        const row = newRow();
        // Only the columns there still are.
        for (const field of fields) row.values[field.key] = value[field.key] ?? row.values[field.key]!;
        return row;
      }),
      newRow(),
    ];
  },
});
function startOver() {
  draft.clear();
  checked.value = false;
  rows.value = [
    newRow(),
    newRow(),
    newRow(),
  ];
}
// The page closes the form right after a successful save, and leaves it open after a failed one.
watch(() => pending, (saving) => {
  if (saving || !open.value) return;
  setTimeout(() => {
    if (!open.value) draft.clear();
  });
});

/** A clash shows at once; a missing value only after trying to save. */
function problem(row: BatchRow, field: BatchField): string | undefined {
  const found = problems.value[row.key]?.[field.key];
  if (!found || (found === "required" && !checked.value)) return undefined;
  return t(`common.batch.${found}`, {
    code: suggestCode(row.values["code"]),
  });
}

async function focusRow(index: number) {
  await nextTick();
  list.value?.querySelectorAll<HTMLElement>("[data-batch-row]")[index]?.querySelector("input")?.focus();
}

function add() {
  if (rows.value.length >= MAX_NEW_ITEMS) return;
  rows.value.push(newRow());
  void focusRow(rows.value.length - 1);
}

function remove(index: number) {
  rows.value.splice(index, 1);
  if (rows.value.length === 0) rows.value.push(newRow());
}

/** Enter moves to the next row, and starts one after the last. */
function next(event: KeyboardEvent, index: number) {
  if (event.isComposing) return;
  event.preventDefault();
  if (index === rows.value.length - 1) add();
  else void focusRow(index + 1);
}

/** A copied list or spreadsheet range fills the rows below, one line each. */
function paste(event: ClipboardEvent, index: number, field: BatchField) {
  const cells = pastedCells(event.clipboardData?.getData("text/plain") ?? "");
  if (!cells) return;
  event.preventDefault();

  const targets = fields.slice(fields.indexOf(field)).filter(item => item.type !== "select");
  cells.slice(0, MAX_NEW_ITEMS - index).forEach((line, offset) => {
    if (!rows.value[index + offset]) rows.value.push(newRow());
    const { values } = rows.value[index + offset]!;
    targets.forEach((target, column) => {
      const cell = line[column];
      if (cell === undefined) return;
      if (target.type === "number") {
        const number = Number(cell);
        values[target.key] = cell && Number.isFinite(number)
          ? number
          : null;
      }
      else {
        values[target.key] = cell.slice(0, target.maxlength);
      }
    });
  });
}

/** After some were saved and others refused: only the refused ones stay, to correct and send again. */
function keepOnly(indexes: number[]) {
  const kept = filled.value.filter((_, index) => indexes.includes(index));
  rows.value = kept.length > 0
    ? kept
    : [
        newRow(),
      ];
}
defineExpose({ keepOnly });

function submit() {
  checked.value = true;
  if (filled.value.length === 0 || Object.keys(problems.value).length > 0) return;
  emit("save", filled.value.map(row => ({ ...row.values })));
}
</script>

<template>
  <FormDraftNotice
    v-if="!open && draft.stored.value"
    :title="t('drafts.batch', { count: draft.stored.value.length, title }, draft.stored.value.length)"
    @resume="open = true"
    @discard="draft.clear()"
  />

  <UModal
    v-model:open="open"
    :title="title"
    :description="t('common.batch.help')"
    :ui="{ content: 'sm:max-w-4xl' }"
  >
    <template #body>
      <UForm
        :state="rows"
        class="space-y-5"
        @submit="submit"
      >
        <slot name="shared" />

        <div
          ref="list"
          :style="{ '--batch-columns': columns }"
        >
          <div
            class="hidden gap-3 pb-2 text-sm font-medium text-default sm:grid sm:grid-cols-(--batch-columns)"
            aria-hidden="true"
          >
            <span
              v-for="field in fields"
              :key="field.key"
            >
              {{ field.label }}<span
                v-if="field.required"
                class="text-error"
              > *</span>
            </span>
          </div>

          <ul
            v-auto-animate
            class="space-y-3"
          >
            <li
              v-for="(row, index) in rows"
              :key="row.key"
              data-batch-row
              class="grid items-start gap-3 border-b border-default pb-4 sm:grid-cols-(--batch-columns) sm:border-0 sm:pb-0"
            >
              <UFormField
                v-for="field in fields"
                :key="field.key"
                :label="field.label"
                :required="field.required"
                :error="problem(row, field)"
                :ui="{ labelWrapper: 'sm:sr-only', container: 'sm:mt-0' }"
              >
                <USelectMenu
                  v-if="field.type === 'select'"
                  v-model="(row.values[field.key] as string)"
                  :items="field.items ?? []"
                  value-key="value"
                  :aria-label="field.label"
                  class="w-full"
                />

                <UInputNumber
                  v-else-if="field.type === 'number'"
                  v-model="(row.values[field.key] as number | null)"
                  :placeholder="field.placeholder"
                  :min="field.min"
                  :max="field.max"
                  :step="field.step"
                  :increment="false"
                  :decrement="false"
                  :aria-label="field.label"
                  class="w-full"
                  @keydown.enter="next($event, index)"
                />

                <FormSuggestInput
                  v-else-if="field.type === 'suggest'"
                  v-model="(row.values[field.key] as string)"
                  :suggestions="field.suggestions ?? []"
                  :placeholder="field.placeholder"
                  :maxlength="field.maxlength"
                  :aria-label="field.label"
                />

                <UInput
                  v-else
                  v-model="(row.values[field.key] as string)"
                  :type="field.type === 'email' ? 'email' : 'text'"
                  :placeholder="field.placeholder"
                  :maxlength="field.maxlength"
                  :aria-label="field.label"
                  :class="field.key === 'code' ? 'w-full uppercase' : 'w-full'"
                  @keydown.enter="next($event, index)"
                  @paste="paste($event, index, field)"
                />
              </UFormField>

              <UButton
                icon="i-lucide-trash-2"
                color="error"
                variant="ghost"
                size="sm"
                :aria-label="t('common.batch.remove', { number: index + 1 })"
                class="justify-self-end"
                @click="remove(index)"
              />
            </li>
          </ul>
        </div>

        <UButton
          :label="t('common.batch.addRow')"
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
          size="sm"
          :disabled="rows.length >= MAX_NEW_ITEMS"
          @click="add"
        />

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
            :label="submitLabel ? submitLabel : filled.length > 1 ? t('common.batch.addMany', { count: filled.length }) : t('common.add')"
            :loading="pending"
            :disabled="disabled || filled.length === 0"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
