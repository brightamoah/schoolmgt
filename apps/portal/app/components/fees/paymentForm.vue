<script lang="ts" setup>
import type { BilledLearner, Institution, LearnerAccount, Payment, PaymentMethod } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { localDate, paymentMethodSchema } from "@athena/contracts";

const { institution, learner = null, suggestedMinor = null } = defineProps<{
  institution: Institution;
  /** Fixed learner; without one the form asks. */
  learner?: BilledLearner | null;
  /** Usually what the learner still owes. */
  suggestedMinor?: number | null;
}>();

const emit = defineEmits<{ saved: [payment: Payment] }>();
const open = defineModel<boolean>("open", { default: false });

type State = {
  learnerId: string | undefined;
  amount: number | null;
  method: PaymentMethod;
  reference: string;
  paidBy: string;
  note: string;
  receivedOn: string;
};

const { t } = useI18n();
const money = useMoney(() => institution.currency);
const confirm = useConfirm();
const { run, pending } = useApiAction();

const today = computed<string>(() => localDate(institution.timezone));
/** The same id is sent again after a failed or repeated submit, so a payment is recorded once. */
const requestId = ref<string>("");

function defaults(): State {
  return {
    learnerId: learner?.id,
    amount: suggestedMinor || null,
    method: "cash",
    reference: "",
    paidBy: "",
    note: "",
    receivedOn: today.value,
  };
}
const state = reactive<State>(defaults());

watch(open, (value) => {
  if (!value) return;
  Object.assign(state, defaults());
  requestId.value = crypto.randomUUID();
});

/** What the chosen learner owes, as the amount to start from. An amount somebody typed is never replaced. */
const account = shallowRef<LearnerAccount | null>(null);
const loadingOwed = ref<boolean>(false);
let filled: number | null = null;
watch(() => state.learnerId, async (id) => {
  account.value = null;
  if (learner || !open.value) return;
  if (state.amount === filled) state.amount = null;
  filled = null;
  if (!id) return;
  loadingOwed.value = true;
  try {
    const { data } = await $fetch<{ data: LearnerAccount }>(`/api/fees/accounts/${id}`, {
      query: { institution_id: institution.id },
    });
    // Somebody else may have been chosen while it loaded.
    if (state.learnerId !== id) return;
    account.value = data;
    if (state.amount === null) {
      filled = data.owed_minor || null;
      state.amount = filled;
    }
  }
  catch {
    // The amount can still be typed.
  }
  finally {
    if (state.learnerId === id) loadingOwed.value = false;
  }
});

/** Under the amount: what is owed, and what happens to anything above it. */
const owedMinor = computed<number | null>(() => account.value?.owed_minor ?? (learner ? suggestedMinor : null));
const owedHint = computed<string | undefined>(() => {
  if (loadingOwed.value) return t("fees.payment.loadingOwed");
  if (owedMinor.value === null) return undefined;
  if (owedMinor.value === 0) return t("fees.payment.owesNothing");
  const left = owedMinor.value - (state.amount ?? 0);
  if (left > 0) {
    return t("fees.payment.leaves", {
      owed: money(owedMinor.value),
      left: money(left),
    });
  }
  return left < 0
    ? t("fees.payment.credit", {
        owed: money(owedMinor.value),
        credit: money(-left),
      })
    : t("fees.payment.settles", {
        owed: money(owedMinor.value),
      });
});

const methodItems = computed<SelectMenuItem[]>(() =>
  paymentMethodSchema.options.map(value => ({
    label: t(`fees.methods.${value}`),
    value,
  })));
const canSubmit = computed<boolean>(() => Boolean(state.learnerId && state.amount && state.receivedOn));

async function submit() {
  if (!canSubmit.value || !state.amount) return;
  const confirmed = await confirm({
    icon: "i-lucide-banknote",
    title: t("confirm.payment.title"),
    description: t("confirm.payment.description"),
    details: [
      ...(learner ?? account.value
        ? [
            {
              label: t("fees.learner"),
              value: (learner ?? account.value!.learner).name,
            },
          ]
        : []),
      {
        label: t("confirm.payment.amount"),
        value: money(state.amount),
      },
      {
        label: t("fees.payment.method"),
        value: t(`fees.methods.${state.method}`),
      },
    ],
    confirmLabel: t("fees.payment.record"),
  });
  if (!confirmed) return;
  const result = await run(() => $fetch<{ data: Payment }>("/api/fees/payments", {
    method: "POST",
    body: {
      institution_id: institution.id,
      learner_id: state.learnerId,
      request_id: requestId.value,
      amount_minor: state.amount,
      method: state.method,
      reference: state.reference || null,
      paid_by: state.paidBy || null,
      note: state.note || null,
      received_on: state.receivedOn,
    },
  }));
  if (result) {
    open.value = false;
    emit("saved", result.data);
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('fees.payment.record')"
    :description="t('fees.payment.description')"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          :label="t('fees.learner')"
          name="learnerId"
          required
        >
          <UInput
            v-if="learner"
            :model-value="`${learner.name} · ${learner.admission_number}`"
            disabled
            class="w-full"
          />

          <FeesLearnerPicker
            v-else
            v-model="state.learnerId"
            :institution-id="institution.id"
          />
        </UFormField>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            :label="t('fees.amount')"
            name="amount"
            :help="owedHint"
            required
          >
            <FormMoneyInput
              v-model="state.amount"
              :currency="institution.currency"
            />
          </UFormField>

          <UFormField
            :label="t('fees.payment.receivedOn')"
            name="receivedOn"
            required
          >
            <FormDatePicker
              v-model="state.receivedOn"
              :max="today"
              :aria-label="t('fees.payment.receivedOn')"
            />
          </UFormField>

          <UFormField
            :label="t('fees.payment.method')"
            name="method"
            required
          >
            <USelectMenu
              v-model="state.method"
              :items="methodItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('fees.payment.reference')"
            name="reference"
          >
            <UInput
              v-model="state.reference"
              :maxlength="80"
              :placeholder="t('fees.payment.referenceHint')"
              class="w-full"
            />
          </UFormField>
        </div>

        <UFormField
          :label="t('fees.payment.paidBy')"
          name="paidBy"
        >
          <UInput
            v-model="state.paidBy"
            :placeholder="t('placeholders.paidBy')"
            :maxlength="120"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('fees.payment.note')"
          name="note"
        >
          <UTextarea
            v-model="state.note"
            :placeholder="t('placeholders.paymentNote')"
            :maxlength="240"
            :rows="2"
            class="w-full"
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
            :label="t('fees.payment.submit')"
            :loading="pending"
            :disabled="!canSubmit"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
