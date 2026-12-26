<script lang="ts" setup>
import type { Institution, InvoiceDesign, InvoiceDetail } from "@athena/contracts";
import type { RadioGroupItem, SelectMenuItem } from "@nuxt/ui";
import { DEFAULT_INVOICE_DESIGN, invoiceLayoutSchema, paperSizeSchema } from "@athena/contracts";

const { institution, design } = defineProps<{
  institution: Institution;
  design: InvoiceDesign;
}>();

const emit = defineEmits<{
  saved: [design: InvoiceDesign];
}>();

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { showResult } = useServerToast();

const state = reactive<InvoiceDesign>({ ...design });
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");

watch(() => design, (value) => {
  Object.assign(state, value);
});

const current = computed<InvoiceDesign>(() => normaliseDesign(state));
const changed = computed<boolean>(() => JSON.stringify(current.value) !== JSON.stringify(normaliseDesign(design)));
const isDefault = computed<boolean>(() =>
  JSON.stringify(current.value) === JSON.stringify(normaliseDesign({
    ...state,
    ...DEFAULT_INVOICE_DESIGN,
  })));
useUnsavedChanges(() => changed.value);

const layoutItems = computed<RadioGroupItem[]>(() =>
  invoiceLayoutSchema.options.map(value => ({
    label: t(`settings.invoices.layouts.${value}.label`),
    description: t(`settings.invoices.layouts.${value}.description`),
    value,
  })));
const paperItems = computed<SelectMenuItem[]>(() =>
  paperSizeSchema.options.map(value => ({
    label: t(`settings.invoices.papers.${value}`),
    value,
  })));
const switches = ["show_logo", "show_contact", "show_balance"] as const;

const ownColour = computed<boolean>({
  get: () => state.accent_color !== null,
  set: (value) => {
    state.accent_color = value
      ? design.accent_color ?? "#1d4ed8"
      : null;
  },
});
/** The picker can answer in capitals; the server keeps one spelling. */
const pickedColour = computed<string>({
  get: () => state.accent_color ?? "",
  set: (value) => {
    if (/^#[0-9a-f]{6}$/i.test(value)) state.accent_color = value.toLowerCase();
  },
});

/** Invented figures, so the preview works before the first real invoice. */
const sample = computed<InvoiceDetail>(() => {
  const unit = 10 ** currencyDigits(institution.currency);
  const lines = [
    { category: "tuition" as const, amount: 850 },
    { category: "feeding" as const, amount: 300 },
    { category: "books" as const, amount: 150 },
  ];
  return {
    id: "sample",
    institution_id: institution.id,
    invoice_number: `INV/${institution.code}/${todayIsoDate().slice(0, 4)}/00001`,
    title: t("settings.invoices.sample.title"),
    currency: institution.currency,
    issued_on: todayIsoDate(),
    due_on: todayIsoDate(),
    state: "part_paid",
    total_minor: 1300 * unit,
    paid_minor: 500 * unit,
    balance_minor: 800 * unit,
    cancel_reason: null,
    learner: {
      id: "sample",
      name: t("settings.invoices.sample.learner"),
      admission_number: `${institution.code}/2026/0001`,
      class_name: t("settings.invoices.sample.class"),
    },
    lines: lines.map(line => ({
      id: line.category,
      kind: "charge" as const,
      category: line.category,
      description: t(`fees.categories.${line.category}`),
      amount_minor: line.amount * unit,
    })),
  };
});

function useDefault() {
  Object.assign(state, DEFAULT_INVOICE_DESIGN);
}

async function submit() {
  if (!(await confirmSave())) return;
  pending.value = true;
  errorMessage.value = "";
  try {
    const result = await $fetch<{ data: InvoiceDesign }>("/api/fees/invoice-design", {
      method: "PUT",
      body: { ...current.value, institution_id: institution.id },
    });
    emit("saved", result.data);
    showResult(result);
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("settings.invoices.saveError"));
  }
  finally {
    pending.value = false;
  }
}
</script>

<template>
  <UForm
    :state="state"
    class="space-y-4"
    @submit="submit"
  >
    <UPageCard
      :title="t('settings.invoices.title')"
      :description="t('settings.invoices.description', { school: institution.name })"
      variant="naked"
      orientation="horizontal"
    >
      <div class="flex flex-wrap gap-2 lg:ms-auto">
        <UButton
          :label="t('settings.invoices.useDefault')"
          color="neutral"
          variant="outline"
          :disabled="isDefault"
          @click="useDefault"
        />

        <UButton
          type="submit"
          :label="t('common.save')"
          :loading="pending"
          :disabled="!changed"
        />
      </div>
    </UPageCard>

    <div v-auto-animate>
      <UAlert
        v-if="errorMessage"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="errorMessage"
      />
    </div>

    <div class="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <UPageCard
        variant="subtle"
        :ui="{ container: 'gap-5' }"
      >
        <UFormField
          :label="t('settings.invoices.layout')"
          name="layout"
          required
        >
          <URadioGroup
            v-model="state.layout"
            :items="layoutItems"
            variant="card"
          />
        </UFormField>

        <UFormField
          :label="t('settings.invoices.paper')"
          name="paper_size"
          required
        >
          <USelectMenu
            v-model="state.paper_size"
            :items="paperItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <div
          v-auto-animate
          class="space-y-3"
        >
          <USwitch
            v-model="ownColour"
            :label="t('settings.invoices.ownColour')"
            :description="t('settings.invoices.ownColourHint')"
          />

          <UColorPicker
            v-if="ownColour"
            v-model="pickedColour"
          />
        </div>

        <USwitch
          v-for="key in switches"
          :key="key"
          v-model="state[key]"
          :label="t(`settings.invoices.${key}`)"
        />

        <UFormField
          :label="t('settings.invoices.heading')"
          name="heading"
        >
          <UInput
            :model-value="state.heading ?? ''"
            :maxlength="40"
            :placeholder="t('fees.document.heading')"
            class="w-full"
            @update:model-value="state.heading = String($event)"
          />
        </UFormField>

        <UFormField
          :label="t('settings.invoices.instructions')"
          :description="t('settings.invoices.instructionsHint')"
          name="payment_instructions"
        >
          <UTextarea
            :model-value="state.payment_instructions ?? ''"
            :placeholder="t('placeholders.paymentInstructions')"
            :maxlength="600"
            :rows="4"
            autoresize
            class="w-full"
            @update:model-value="state.payment_instructions = String($event)"
          />
        </UFormField>

        <UFormField
          :label="t('settings.invoices.footer')"
          name="footer_note"
        >
          <UTextarea
            :model-value="state.footer_note ?? ''"
            :placeholder="t('placeholders.footerNote')"
            :maxlength="300"
            :rows="2"
            autoresize
            class="w-full"
            @update:model-value="state.footer_note = String($event)"
          />
        </UFormField>

        <UFormField
          :label="t('settings.invoices.signature')"
          :description="t('settings.invoices.signatureHint')"
          name="signature_label"
        >
          <UInput
            :model-value="state.signature_label ?? ''"
            :placeholder="t('placeholders.signature')"
            :maxlength="60"
            class="w-full"
            @update:model-value="state.signature_label = String($event)"
          />
        </UFormField>
      </UPageCard>

      <section class="space-y-3 xl:sticky xl:top-0">
        <h3 class="text-sm font-medium text-muted">
          {{ t("settings.invoices.preview") }}
        </h3>

        <FeesSheetFrame :paper="state.paper_size">
          <FeesInvoiceSheet
            :invoice="sample"
            :institution="institution"
            :design="current"
          />
        </FeesSheetFrame>
      </section>
    </div>
  </UForm>
</template>
