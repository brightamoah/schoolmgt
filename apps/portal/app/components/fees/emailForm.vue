<script lang="ts" setup>
import type { Institution, InvoiceMailPreview, InvoiceSelection } from "@athena/contracts";
import { MAX_EMAIL_INVOICES, MAX_MAIL_LOGO } from "@athena/contracts";

/** Emails invoices to the guardians who pay. Shows first who gets one, and who cannot be reached. */
const { institution, selection } = defineProps<{
  institution: Institution;
  selection: InvoiceSelection;
}>();
const emit = defineEmits<{ sent: [] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const { run, pending } = useApiAction();
const { logoUrl } = useTenant();

const note = ref<string>("");
const preview = ref<InvoiceMailPreview | null>(null);
const loadError = ref<unknown>(null);

async function load() {
  preview.value = null;
  loadError.value = null;
  try {
    const { data } = await $fetch<{ data: InvoiceMailPreview }>("/api/fees/invoices/email/preview", {
      method: "POST",
      body: { institution_id: institution.id, selection },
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
      { key: "invoices", value: preview.value.invoices },
      { key: "emails", value: preview.value.emails },
      { key: "unreachable", value: preview.value.unreachable },
    ]
  : []);

async function send() {
  const result = await run(async () => {
    const logo = logoUrl.value
      ? await mailLogo(logoUrl.value)
      : null;
    return $fetch("/api/fees/invoices/email", {
      method: "POST",
      body: {
        institution_id: institution.id,
        selection,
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
    :title="t('fees.email.title')"
    :description="t('fees.email.description')"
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
            :key="fact.key"
            class="space-y-1"
          >
            <dt class="text-sm text-muted">
              {{ t(`fees.email.facts.${fact.key}`) }}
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
          :title="t('fees.email.limit', { limit: MAX_EMAIL_INVOICES, count: preview.beyond_limit })"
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
