<script lang="ts" setup>
import type { BilledLearner, Institution, LearnerAccount, Payment, PaymentMethod } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import type { PaymentChange } from "~/lib/device/paymentChange";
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

const { t, locale } = useI18n();
const money = useMoney(() => institution.currency);
const confirm = useConfirm();
const { run, pending } = useApiAction();
const { showResult } = useServerToast();
const savedOnDevice = useSavedOnDevice();
const { online, balances, savePayment, receiptsLeft } = useOffline();
const saving = ref<boolean>(false);
/** Why it was not saved, shown in the form. */
const problem = ref<{ title: string; description: string } | null>(null);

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
  problem.value = null;
}, { immediate: true });

/** What the chosen learner owes, as the amount to start from. An amount somebody typed is never replaced. */
type Known = { learner: BilledLearner; owed_minor: number; as_of?: string };
const account = shallowRef<Known | null>(null);
const loadingOwed = ref<boolean>(false);
let filled: number | null = null;

/** From the school, or what this device knows when the school cannot be reached or does not have the learner yet. */
async function findAccount(id: string): Promise<Known | null> {
  if (online.value) {
    const answer = await $fetch<{ data: LearnerAccount }>(`/api/fees/accounts/${id}`, {
      query: { institution_id: institution.id },
      headers: { "x-athena-live": "1" },
    }).catch(() => null);
    if (answer) return answer.data;
  }
  const balance = (await balances(institution.id)).find(item => item.id === id);
  return balance
    ? {
        learner: {
          id,
          name: balance.name,
          admission_number: balance.admission_number,
          class_name: balance.class_name,
        },
        owed_minor: balance.owed_minor,
        as_of: balance.as_of,
      }
    : null;
}

watch(() => state.learnerId, async (id) => {
  account.value = null;
  if (learner || !open.value) return;
  if (state.amount === filled) state.amount = null;
  filled = null;
  if (!id) return;
  loadingOwed.value = true;
  const found = await findAccount(id);
  // Somebody else may have been chosen while it loaded.
  if (state.learnerId !== id) return;
  loadingOwed.value = false;
  account.value = found;
  if (found && state.amount === null) {
    filled = found.owed_minor || null;
    state.amount = filled;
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

/** Without internet the balance may be out of date, and the receipt may not have its number yet. */
const deviceHint = computed<string | null>(() => {
  if (online.value) return null;
  return [
    ...(account.value?.as_of
      ? [
          t("fees.payment.balanceAsOf", {
            time: formatDateTime(account.value.as_of, locale.value),
          }),
        ]
      : []),
    t((receiptsLeft.value[institution.id] ?? 0) > 0
      ? "fees.payment.offlineNumber"
      : "fees.payment.offlineReference"),
  ].join(" ");
});

const methodItems = computed<SelectMenuItem[]>(() =>
  paymentMethodSchema.options.map(value => ({
    label: t(`fees.methods.${value}`),
    value,
  })));
const canSubmit = computed<boolean>(() => Boolean(state.learnerId && state.amount && state.receivedOn));

function done(payment: Payment) {
  open.value = false;
  emit("saved", payment);
}

/** Keeps it on this device until the school has it. False when it has to be sent directly. */
async function saveOnDevice(body: PaymentChange["body"], payer: BilledLearner): Promise<boolean> {
  const payment: Payment = {
    id: body.request_id,
    institution_id: institution.id,
    receipt_number: "",
    currency: institution.currency,
    amount_minor: body.amount_minor,
    method: body.method,
    reference: body.reference ?? null,
    paid_by: body.paid_by ?? null,
    note: body.note ?? null,
    received_on: body.received_on,
    status: "recorded",
    reversal_reason: null,
    allocations: [],
    learner: payer,
  };
  const outcome = await savePayment({ payment, body }, today.value);
  if (!outcome) return false;
  if (outcome.state === "sent") {
    const answer = outcome.result as { data: Payment } | null;
    showResult(answer);
    done(answer?.data ?? payment);
  }
  else if (outcome.state === "refused") {
    problem.value = outcome.change.problem;
  }
  else {
    savedOnDevice.show();
    done((outcome.change.payload as PaymentChange).payment);
  }
  return true;
}

async function submit() {
  if (!canSubmit.value || !state.amount || !state.learnerId || saving.value) return;
  const payer = learner ?? account.value?.learner;
  const confirmed = await confirm({
    icon: "i-lucide-banknote",
    title: t("confirm.payment.title"),
    description: t("confirm.payment.description"),
    details: [
      ...(payer
        ? [
            {
              label: t("fees.learner"),
              value: payer.name,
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
  const body = {
    institution_id: institution.id,
    learner_id: state.learnerId,
    request_id: requestId.value,
    amount_minor: state.amount,
    method: state.method,
    reference: state.reference.trim() || null,
    paid_by: state.paidBy.trim() || null,
    note: state.note.trim() || null,
    received_on: state.receivedOn,
  };
  problem.value = null;
  saving.value = true;
  try {
    if (payer && await saveOnDevice(body, payer)) return;
    const result = await run(() => $fetch<{ data: Payment }>("/api/fees/payments", { method: "POST", body }));
    if (result) done(result.data);
  }
  finally {
    saving.value = false;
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
        <UAlert
          v-if="problem"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="problem.title"
          :description="problem.description"
        />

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

        <p
          v-if="deviceHint"
          class="text-sm text-muted"
        >
          {{ deviceHint }}
        </p>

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
            :loading="pending || saving"
            :disabled="!canSubmit"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
