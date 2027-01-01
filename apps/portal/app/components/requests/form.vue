<script lang="ts" setup>
import type { Institution, RequestSetup, RequestType } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import type { RequestQueued } from "~/composables/useOffline";
import { stepsFor } from "@athena/contracts";
import { uuidv7 } from "@athena/domain-kit";

const { institution, types, unsent = null } = defineProps<{
  institution: Institution;
  types: RequestSetup["types"];
  /** Written on this device and not at the school yet. */
  unsent?: RequestQueued | null;
}>();
const emit = defineEmits<{ sent: [] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const save = useSaveRequest();
const money = useMoney(() => institution.currency);

interface State {
  typeId: string | undefined;
  title: string;
  details: string;
  /** In the smallest unit of the currency. */
  amount: number | null;
}
type Written = { type_id: string; title: string; details: string | null; amount_minor: number | null };
function defaults(): State {
  const written = unsent?.payload.body as Written | undefined;
  return {
    typeId: written?.type_id ?? (types.length === 1
      ? types[0]!.id
      : undefined),
    title: written?.title ?? "",
    details: written?.details ?? "",
    amount: written?.amount_minor ?? null,
  };
}
const state = reactive<State>(defaults());
/** Made once for each new request, so trying again never sends it twice. */
const newId = ref<string>(uuidv7());
const pending = ref<boolean>(false);
watch(open, (value) => {
  if (!value) return;
  Object.assign(state, defaults());
  newId.value = uuidv7();
}, { immediate: true });

const typeItems = computed<SelectMenuItem[]>(() => types.map(type => ({
  label: type.name,
  description: type.description ?? undefined,
  value: type.id,
})));
const type = computed<RequestType | null>(() => types.find(item => item.id === state.typeId) ?? null);
const amountMinor = computed<number | null>(() => type.value?.asks_amount
  ? state.amount
  : null);
const steps = computed(() => stepsFor(type.value?.steps ?? [], amountMinor.value));
const ready = computed<boolean>(() => type.value !== null
  && state.title.trim().length > 2);
/** Asked on sending: the amount is only known once somebody has left its field, which pressing the button does. */
const amountMissing = ref<boolean>(false);

async function submit() {
  if (!type.value || !ready.value) return;
  amountMissing.value = type.value.asks_amount && !amountMinor.value;
  if (amountMissing.value) return;
  const id = unsent?.target ?? newId.value;
  pending.value = true;
  const saved = await save.run(id, {
    action: "staff_request",
    method: "POST",
    path: "/api/requests",
    institution_id: institution.id,
    name: state.title.trim(),
    detail: [
      type.value.name,
      amountMinor.value
        ? money(amountMinor.value)
        : "",
    ].filter(Boolean).join(" · "),
    open: "/requests",
    body: {
      id,
      institution_id: institution.id,
      type_id: type.value.id,
      title: state.title.trim(),
      details: state.details.trim() || null,
      amount_minor: amountMinor.value,
    },
  });
  pending.value = false;
  if (!saved) return;
  open.value = false;
  emit("sent");
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('requests.new')"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          :label="t('requests.fields.type')"
          :help="type?.description ?? undefined"
          required
        >
          <USelectMenu
            v-model="state.typeId"
            :items="typeItems"
            value-key="value"
            :placeholder="t('placeholders.choose')"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('requests.fields.title')"
          required
        >
          <UInput
            v-model="state.title"
            :placeholder="t('placeholders.requestTitle')"
            :maxlength="140"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-if="type?.asks_amount"
          :label="t('requests.columns.amount')"
          :error="amountMissing ? t('apiErrors.REQUEST_AMOUNT_MISSING') : undefined"
          required
        >
          <FormMoneyInput
            v-model="state.amount"
            :currency="institution.currency"
          />
        </UFormField>

        <UFormField :label="t('requests.fields.details')">
          <UTextarea
            v-model="state.details"
            :placeholder="t('placeholders.requestDetails')"
            :maxlength="2000"
            :rows="4"
            autoresize
            class="w-full"
          />
        </UFormField>

        <div
          v-if="steps.length > 0"
          class="space-y-1.5"
        >
          <p class="text-sm font-medium text-highlighted">
            {{ t("requests.decidedBy") }}
          </p>

          <ol class="list-inside list-decimal text-sm text-muted">
            <li
              v-for="(step, index) in steps"
              :key="index"
            >
              {{ step.approver === "manager" ? t("requests.approvers.yours") : stepName(step, t) }}
            </li>
          </ol>
        </div>

        <div class="flex justify-end gap-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t('requests.send')"
            icon="i-lucide-send"
            :loading="pending"
            :disabled="!ready"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
