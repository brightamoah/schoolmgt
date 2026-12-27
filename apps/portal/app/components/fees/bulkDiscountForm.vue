<script lang="ts" setup>
import type { BulkDiscount } from "@athena/contracts";

/** The same amount or share off every chosen invoice. */
const { currency } = defineProps<{ count: number; currency: string; pending?: boolean }>();
const emit = defineEmits<{ submit: [value: { reason: string; discount: BulkDiscount }] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
type State = { kind: BulkDiscount["kind"]; amount: number | null; percent: number | null; reason: string };
function defaults(): State {
  return {
    kind: "percent",
    amount: null,
    percent: 10,
    reason: "",
  };
}
const state = reactive<State>(defaults());
watch(open, (value) => {
  if (value) Object.assign(state, defaults());
});

const kindItems = computed(() => (["percent", "amount"] as const).map(value => ({
  label: t(`fees.bulk.discountKinds.${value}`),
  value,
})));
const discount = computed<BulkDiscount | null>(() => {
  if (state.kind === "percent") {
    return state.percent
      ? { kind: "percent", percent: state.percent }
      : null;
  }
  return state.amount
    ? { kind: "amount", amount_minor: state.amount }
    : null;
});

function submit() {
  if (discount.value && state.reason.trim().length >= 3) {
    emit("submit", {
      reason: state.reason.trim(),
      discount: discount.value,
    });
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('fees.discount.title')"
    :description="t('fees.bulk.discountDescription', { count }, count)"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <URadioGroup
          v-model="state.kind"
          :items="kindItems"
          :legend="t('fees.bulk.discountKind')"
          orientation="horizontal"
        />

        <UFormField
          v-if="state.kind === 'percent'"
          key="percent"
          :label="t('fees.bulk.percent')"
          name="percent"
          required
        >
          <UInputNumber
            v-model="state.percent"
            :min="1"
            :max="100"
            placeholder="10"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-else
          key="amount"
          :label="t('fees.amount')"
          name="amount"
          required
        >
          <FormMoneyInput
            v-model="state.amount"
            :currency="currency"
          />
        </UFormField>

        <UFormField
          :label="t('fees.reason')"
          :description="t('fees.reasonHint')"
          name="reason"
          required
        >
          <UInput
            v-model="state.reason"
            :placeholder="t('placeholders.reason')"
            :maxlength="120"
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
            :label="t('fees.discount.confirm')"
            :loading="pending"
            :disabled="!discount || state.reason.trim().length < 3"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
