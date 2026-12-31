<script lang="ts" setup>
import type { DocumentMailPreview, Institution, InvoiceSelection, ReceiptSelection } from "@athena/contracts";
import { MAX_EMAIL_DOCUMENTS, MAX_MAIL_LOGO } from "@athena/contracts";

/** Emails invoices, or the receipts of payments, to the guardians who pay. Shows first who gets one, and who cannot be reached. */
const { institution, target } = defineProps<{
  institution: Institution;
  target: { of: "invoices"; selection: InvoiceSelection } | { of: "payments"; selection: ReceiptSelection };
}>();
const emit = defineEmits<{ sent: [] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const { run, pending } = useApiAction();
const { logoUrl } = useTenant();

const note = ref<string>("");
const preview = ref<DocumentMailPreview | null>(null);
const loadError = ref<unknown>(null);

async function load() {
  preview.value = null;
  loadError.value = null;
  try {
    const { data } = await $fetch<{ data: DocumentMailPreview }>(`/api/fees/${target.of}/email/preview`, {
      method: "POST",
      body: { institution_id: institution.id, selection: target.selection },
    });
    preview.value = data;
  }
  catch (error) {
    loadError.value = error;
  }
}
watch(open, (value) => {
  if (!value) return;
  note.value = "";
  void load();
}, { immediate: true });

const facts = computed(() => preview.value
  ? [
      {
        label: t(`fees.email.${target.of}.count`),
        value: preview.value.documents,
      },
      {
        label: t("fees.email.facts.emails"),
        value: preview.value.emails,
      },
      {
        label: t("fees.email.facts.unreachable"),
        value: preview.value.unreachable,
      },
    ]
  : []);

async function send() {
  const result = await run(async () => {
    const logo = logoUrl.value
      ? await mailLogo(logoUrl.value)
      : null;
    return $fetch(`/api/fees/${target.of}/email`, {
      method: "POST",
      body: {
        institution_id: institution.id,
        selection: target.selection,
        note: note.value,
        // Larger than the server takes only for a very unusual picture.
        logo: logo && logo.length <= MAX_MAIL_LOGO
          ? logo
          : null,
      },
    });
  });
  if (!result) return;
  open.value = false;
  emit("sent");
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(`fees.email.${target.of}.title`)"
    :description="t(`fees.email.${target.of}.description`)"
  >
    <template #body>
      <AppLoadError
        v-if="loadError"
        :title="t('fees.loadError')"
        :error="loadError"
        @retry="load"
      />

      <SettingsSkeleton
        v-else-if="!preview"
        :rows="3"
      />

      <UForm
        v-else
        :state="{ note }"
        class="space-y-5"
        @submit="send"
      >
        <dl class="grid grid-cols-3 gap-4">
          <div
            v-for="fact in facts"
            :key="fact.label"
            class="space-y-1"
          >
            <dt class="text-sm text-muted">
              {{ fact.label }}
            </dt>

            <dd class="text-xl font-semibold tabular-nums text-highlighted">
              {{ fact.value }}
            </dd>
          </div>
        </dl>

        <UAlert
          v-if="preview.unreachable > 0"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="t('fees.email.unreachable')"
          :description="preview.unreachable_learners.join(', ')"
          :ui="{ description: 'max-h-32 overflow-y-auto' }"
        />

        <UAlert
          v-if="preview.beyond_limit > 0"
          color="warning"
          variant="subtle"
          icon="i-lucide-info"
          :title="t(`fees.email.${target.of}.limit`, { limit: MAX_EMAIL_DOCUMENTS, count: preview.beyond_limit })"
        />

        <UFormField
          v-if="preview.emails > 0"
          :label="t('fees.email.note')"
          name="note"
        >
          <UTextarea
            v-model="note"
            :placeholder="t('placeholders.invoiceNote')"
            :maxlength="500"
            :rows="3"
            autoresize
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
            v-if="preview.emails > 0"
            type="submit"
            :label="t('fees.email.send', { count: preview.emails }, preview.emails)"
            icon="i-lucide-send"
            :loading="pending"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
