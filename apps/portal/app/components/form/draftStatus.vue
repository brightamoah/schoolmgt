<script lang="ts" setup>
import type { DraftStatus } from "~/composables/useDraft";

/** Says quietly that a draft is kept, and lets people start over. */
const { status } = defineProps<{ status: DraftStatus }>();
const emit = defineEmits<{ discard: [] }>();

const { t } = useI18n();
const confirm = useConfirm();

const icons = {
  saving: "i-lucide-cloud-upload",
  saved: "i-lucide-cloud-check",
  failed: "i-lucide-cloud-off",
} as const;

async function discard() {
  const confirmed = await confirm({
    type: "delete",
    title: t("drafts.discardConfirm.title"),
    description: t("drafts.discardConfirm.description"),
    confirmLabel: t("drafts.discard"),
  });
  if (confirmed) emit("discard");
}
</script>

<template>
  <div
    v-if="status !== 'idle'"
    class="flex items-center gap-2 text-sm text-muted"
  >
    <UIcon
      :name="icons[status]"
      class="size-4 shrink-0"
    />

    <span aria-live="polite">{{ t(`drafts.status.${status}`) }}</span>

    <UButton
      :label="t('drafts.discard')"
      color="error"
      variant="link"
      size="sm"
      class="p-0"
      @click="discard"
    />
  </div>
</template>
