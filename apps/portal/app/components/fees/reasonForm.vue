<script lang="ts" setup>
// Asks for the reason (and for a discount the amount) that money changes must carry.
const { currency, askAmount = false, maxMinor, danger = false } = defineProps<{
  title: string;
  description: string;
  confirmLabel: string;
  currency: string;
  askAmount?: boolean;
  /** Largest amount allowed, in minor units. */
  maxMinor?: number;
  danger?: boolean;
  pending?: boolean;
}>();

const emit = defineEmits<{ submit: [value: { reason: string; amount_minor: number | null }] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const money = useMoney(() => currency);
const state = reactive<{ reason: string; amount: number | null }>({ reason: "", amount: null });

watch(open, (value) => {
  if (value) Object.assign(state, { reason: "", amount: null });
});

const tooLarge = computed<boolean>(() =>
  askAmount && maxMinor !== undefined && (state.amount ?? 0) > maxMinor);
const canSubmit = computed<boolean>(() =>
  state.reason.trim().length >= 3 && (!askAmount || Boolean(state.amount)) && !tooLarge.value);

function submit() {
  if (canSubmit.value) {
    emit("submit", {
      reason: state.reason.trim(),
      amount_minor: state.amount,
    });
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    :description="description"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          v-if="askAmount"
          :label="t('fees.amount')"
          :error="tooLarge ? t('fees.discount.tooLarge', { amount: money(maxMinor ?? 0) }) : undefined"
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
            autofocus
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
            :label="confirmLabel"
            :loading="pending"
            :disabled="!canSubmit"
            :color="danger ? 'error' : 'primary'"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
