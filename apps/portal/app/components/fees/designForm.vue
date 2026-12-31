<script lang="ts" setup>
import type { Institution, InvoiceDesign, InvoiceDetail, NumberFormat, Payment } from "@athena/contracts";
import type { RadioGroupItem, SelectMenuItem, TabsItem } from "@nuxt/ui";
import { DEFAULT_BALANCE_COLOR, DEFAULT_INVOICE_DESIGN, DEFAULT_NUMBER_FORMATS, DEFAULT_PAID_COLOR, formatDocumentNumber, invoiceLayoutSchema, paperSizeSchema, receiptPaperSizeSchema } from "@athena/contracts";

const {
  institution,
  design,
  numberFormat,
  receiptFormat = DEFAULT_NUMBER_FORMATS.receipt,
  admissionFormat = DEFAULT_NUMBER_FORMATS.admission,
} = defineProps<{
  institution: Institution;
  design: InvoiceDesign;
  /** So the preview shows the school's own numbers. */
  numberFormat: NumberFormat;
  receiptFormat?: NumberFormat;
  admissionFormat?: NumberFormat;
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
const previewTab = ref<"invoice" | "receipt">("invoice");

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
const receiptPaperItems = computed<SelectMenuItem[]>(() =>
  receiptPaperSizeSchema.options.map(value => ({
    label: t(`settings.invoices.papers.${value}`),
    value,
  })));
const previewItems = computed<TabsItem[]>(() => [
  {
    label: t("settings.invoices.previewKind.invoice"),
    value: "invoice",
    icon: "i-lucide-file-text",
  },
  {
    label: t("settings.invoices.previewKind.receipt"),
    value: "receipt",
    icon: "i-lucide-receipt",
  },
]);
const switches = ["show_logo", "show_contact", "show_balance"] as const;

const colours = computed(() => [
  {
    key: "accent_color" as const,
    fallback: "var(--ui-primary)",
    fallbackLabel: t("settings.invoices.schoolColour"),
  },
  {
    key: "paid_color" as const,
    fallback: DEFAULT_PAID_COLOR,
    fallbackLabel: t("settings.invoices.defaultPaid"),
  },
  {
    key: "balance_color" as const,
    fallback: DEFAULT_BALANCE_COLOR,
    fallbackLabel: t("settings.invoices.defaultBalance"),
  },
]);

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
    invoice_number: formatDocumentNumber(numberFormat, {
      code: institution.code,
      date: todayIsoDate(),
      sequence: 1,
    }),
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
      admission_number: formatDocumentNumber(admissionFormat, {
        code: institution.code,
        date: todayIsoDate(),
        sequence: 1,
      }),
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

/** Matching sample payment so administrators can compare the receipt designs alongside invoices. */
const samplePayment = computed<Payment>(() => {
  const unit = 10 ** currencyDigits(institution.currency);
  return {
    id: "sample-payment",
    institution_id: institution.id,
    receipt_number: formatDocumentNumber(receiptFormat, {
      code: institution.code,
      date: todayIsoDate(),
      sequence: 1,
    }),
    currency: institution.currency,
    amount_minor: 500 * unit,
    method: "mobile_money",
    received_on: todayIsoDate(),
    reference: "MM-482910",
    paid_by: t("settings.invoices.sample.paidBy"),
    note: null,
    status: "recorded",
    reversal_reason: null,
    learner: sample.value.learner,
    allocations: [
      {
        invoice_id: sample.value.id,
        invoice_number: sample.value.invoice_number,
        title: sample.value.title,
        amount_minor: 500 * unit,
      },
    ],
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
    class="@container space-y-4"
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

    <!-- By the room this form has, not the window: zooming or a side panel must not move the preview below. -->
    <div class="grid grid-cols-1 items-start gap-6 @2xl:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] @4xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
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

        <UFormField
          :label="t('settings.invoices.receiptPaper')"
          name="receipt_paper_size"
          required
        >
          <USelectMenu
            v-model="state.receipt_paper_size"
            :items="receiptPaperItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-for="colour in colours"
          :key="colour.key"
          :label="t(`settings.invoices.${colour.key}`)"
          :name="colour.key"
        >
          <FormColorField
            v-model="state[colour.key]"
            :fallback="colour.fallback"
            :fallback-label="colour.fallbackLabel"
          />
        </UFormField>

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

      <section class="space-y-3 @2xl:sticky @2xl:top-0">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-medium text-muted">
            {{ t("settings.invoices.preview") }}
          </h3>

          <UTabs
            v-model="previewTab"
            :items="previewItems"
            :content="false"
            size="sm"
          />
        </div>

        <FeesSheetFrame
          v-if="previewTab === 'invoice'"
          :paper="state.paper_size"
        >
          <FeesInvoiceSheet
            :invoice="sample"
            :institution="institution"
            :design="current"
          />
        </FeesSheetFrame>

        <FeesSheetFrame
          v-else
          :paper="state.receipt_paper_size"
        >
          <FeesReceipt
            :payment="samplePayment"
            :institution="institution"
            :design="current"
            :owed-minor="sample.balance_minor"
          />
        </FeesSheetFrame>
      </section>
    </div>
  </UForm>
</template>
