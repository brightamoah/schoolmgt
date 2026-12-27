<script lang="ts" setup>
import type { CatalogStatus, Programme } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import type { BatchField, BatchValue } from "~/utils/batchRows";
import { catalogStatusSchema } from "@athena/contracts";

const { institutionId, programme = null, codes = [], awards = [] } = defineProps<{
  institutionId: string;
  programme?: Programme | null;
  /** Codes already used. */
  codes?: string[];
  /** Awards of the other programmes. */
  awards?: (string | null)[];
}>();

const emit = defineEmits<{
  saved: [];
}>();

const open = defineModel<boolean>("open", { default: false });

interface ProgrammeState {
  code: string;
  name: string;
  description: string;
  award: string;
  durationPeriods: number | null;
  creditsRequired: number | null;
  status: CatalogStatus;
}

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();

function defaults(): ProgrammeState {
  return {
    code: programme?.code ?? "",
    name: programme?.name ?? "",
    description: programme?.description ?? "",
    award: programme?.award ?? "",
    durationPeriods: programme?.duration_periods ?? null,
    creditsRequired: programme?.credits_required ?? null,
    status: programme?.status ?? "active",
  };
}

const state = reactive<ProgrammeState>(defaults());

watch(open, (value) => {
  if (value) Object.assign(state, defaults());
});

const statusItems = computed<SelectMenuItem[]>(() =>
  catalogStatusSchema.options.map(value => ({
    label: t(`academics.catalogStatus.${value}`),
    value,
  })),
);

async function submit() {
  if (!programme || !(await confirmSave(programme.name))) return;
  const body = {
    code: state.code,
    name: state.name,
    description: state.description,
    award: state.award,
    duration_periods: state.durationPeriods,
    credits_required: state.creditsRequired,
    status: state.status,
  };
  const result = await run(() =>
    $fetch<{ data: Programme }>(`/api/academics/programmes/${programme.id}`, { method: "PUT", body }));
  if (result) {
    emit("saved");
    open.value = false;
  }
}

const awardItems = computed<string[]>(() => mergeSuggestions(awards, awardSuggestions));

const fields = computed<BatchField[]>(() => [
  {
    key: "code",
    label: t("academics.programmes.form.code"),
    placeholder: t("placeholders.programmeCode"),
    required: true,
    maxlength: 24,
    width: "8rem",
  },
  {
    key: "name",
    label: t("academics.programmes.form.name"),
    placeholder: t("placeholders.programme"),
    required: true,
    maxlength: 160,
  },
  {
    key: "award",
    type: "suggest",
    suggestions: awardItems.value,
    label: t("academics.programmes.form.award"),
    placeholder: t("academics.programmes.form.awardHint"),
    maxlength: 80,
    width: "11rem",
  },
  {
    key: "duration",
    label: t("academics.programmes.form.duration"),
    type: "number",
    placeholder: t("placeholders.duration"),
    min: 1,
    max: 60,
    width: "8rem",
  },
]);

async function addAll(rows: Record<string, BatchValue>[]) {
  const result = await run(() => $fetch<{ data: Programme[] }>("/api/academics/programmes", {
    method: "POST",
    body: {
      institution_id: institutionId,
      items: rows.map(row => ({
        code: row["code"],
        name: row["name"],
        award: row["award"],
        duration_periods: row["duration"],
      })),
    },
  }));
  if (result) {
    emit("saved");
    open.value = false;
  }
}
</script>

<template>
  <FormBatchModal
    v-if="!programme"
    v-model:open="open"
    :title="t('academics.programmes.add')"
    :draft="`programmes:${institutionId}`"
    :fields="fields"
    :taken="codes"
    :pending="pending"
    @save="addAll"
  />

  <UModal
    v-else
    v-model:open="open"
    :title="t('academics.programmes.edit')"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <div class="grid gap-4 sm:grid-cols-[9rem_1fr]">
          <UFormField
            :label="t('academics.programmes.form.code')"
            name="code"
            required
          >
            <UInput
              v-model="state.code"
              :placeholder="t('placeholders.programmeCode')"
              :maxlength="24"
              required
              class="w-full uppercase"
            />
          </UFormField>

          <UFormField
            :label="t('academics.programmes.form.name')"
            name="name"
            required
          >
            <UInput
              v-model="state.name"
              :placeholder="t('placeholders.programme')"
              :minlength="2"
              :maxlength="160"
              required
              class="w-full"
            />
          </UFormField>
        </div>

        <div class="grid gap-4 sm:grid-cols-3">
          <UFormField
            :label="t('academics.programmes.form.award')"
            name="award"
          >
            <FormSuggestInput
              v-model="state.award"
              :suggestions="awardItems"
              :placeholder="t('academics.programmes.form.awardHint')"
              :maxlength="80"
            />
          </UFormField>

          <UFormField
            :label="t('academics.programmes.form.duration')"
            name="durationPeriods"
          >
            <UInputNumber
              v-model="state.durationPeriods"
              :placeholder="t('placeholders.duration')"
              :min="1"
              :max="60"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('academics.programmes.form.credits')"
            name="creditsRequired"
          >
            <UInputNumber
              v-model="state.creditsRequired"
              :placeholder="t('placeholders.creditsRequired')"
              :min="0"
              :max="9999"
              :step="0.5"
              class="w-full"
            />
          </UFormField>
        </div>

        <UFormField
          :label="t('academics.programmes.form.description')"
          name="description"
        >
          <UTextarea
            v-model="state.description"
            :placeholder="t('placeholders.programmeAbout')"
            :maxlength="1000"
            :rows="3"
            autoresize
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('academics.programmes.form.status')"
          name="status"
          required
        >
          <USelectMenu
            v-model="state.status"
            :items="statusItems"
            value-key="value"
            class="w-full sm:w-48"
          />
        </UFormField>

        <div class="flex justify-end gap-2 pt-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t('common.save')"
            :loading="pending"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
