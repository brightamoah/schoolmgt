<script lang="ts" setup>
import type { BilledLearner, Institution } from "@athena/contracts";
import type { FeeLineDraft } from "~/utils/feeLines";
import { localDate } from "@athena/contracts";
import { uuidv7 } from "@athena/domain-kit";

const { institution, learner = null } = defineProps<{
  institution: Institution;
  learner?: BilledLearner | null;
}>();

const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>("open", { default: false });

type State = { learnerId: string | undefined; title: string; dueOn: string; lines: FeeLineDraft[] };

const { t } = useI18n();
const money = useMoney(() => institution.currency);
const confirm = useConfirm();
const save = useSaveRequest();
const pending = ref<boolean>(false);
/** Made once for each new invoice, so trying again never bills twice. */
const newId = ref<string>(uuidv7());
const today = computed<string>(() => localDate(institution.timezone));

function defaults(): State {
  return {
    learnerId: learner?.id,
    title: "",
    dueOn: today.value,
    lines: [
      newFeeLine(),
    ],
  };
}
const state = reactive<State>(defaults());
watch(open, (value) => {
  if (!value) return;
  Object.assign(state, defaults());
  newId.value = uuidv7();
});

const canSubmit = computed<boolean>(() =>
  Boolean(state.learnerId && state.title.trim().length >= 2 && state.dueOn) && feeLinesReady(state.lines));

async function submit() {
  if (!canSubmit.value) return;
  const total = state.lines.reduce((sum, line) => sum + (line.amount ?? 0), 0);
  const confirmed = await confirm({
    icon: "i-lucide-receipt-text",
    title: t("confirm.invoice.title"),
    description: t("confirm.invoice.description"),
    details: [
      ...(learner
        ? [
            {
              label: t("fees.learner"),
              value: learner.name,
            },
          ]
        : []),
      {
        label: t("confirm.invoice.total"),
        value: money(total),
      },
    ],
    confirmLabel: t("fees.invoice.create"),
  });
  if (!confirmed) return;
  pending.value = true;
  const saved = await save.run(newId.value, {
    action: "invoice",
    method: "POST",
    path: "/api/fees/invoices",
    institution_id: institution.id,
    learner_id: state.learnerId!,
    name: learner?.name ?? state.title.trim(),
    detail: `${state.title.trim()} · ${money(total)}`,
    open: `/learners/${state.learnerId}?tab=fees`,
    body: {
      id: newId.value,
      institution_id: institution.id,
      learner_id: state.learnerId,
      title: state.title,
      due_on: state.dueOn,
      lines: state.lines.map(line => ({
        category: line.category,
        description: line.description,
        amount_minor: line.amount,
      })),
    },
  });
  pending.value = false;
  if (!saved) return;
  open.value = false;
  emit("saved");
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('fees.invoice.create')"
    :description="t('fees.invoice.createDescription')"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          v-if="!learner"
          :label="t('fees.learner')"
          name="learnerId"
          required
        >
          <FeesLearnerPicker
            v-model="state.learnerId"
            :institution-id="institution.id"
          />
        </UFormField>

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
            :label="t('fees.invoice.submit')"
            :loading="pending"
            :disabled="!canSubmit"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
