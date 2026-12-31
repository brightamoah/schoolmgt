<script lang="ts" setup>
/** Lets somebody who receives payments keep receipt numbers on this device, for receipts without internet. */
const { t } = useI18n();
const confirm = useConfirm();
const { run, pending } = useApiAction();
const { current } = useCurrentInstitution();
const { online, receiptsLeft, reserveReceipts, releaseReceipts } = useOffline();

const left = computed<number | undefined>(() => current.value
  ? receiptsLeft.value[current.value.id]
  : undefined);
const isOn = computed<boolean>(() => left.value !== undefined);

async function change(turnOn: boolean) {
  const school = current.value;
  if (!school) return;
  if (turnOn) {
    await run(() => reserveReceipts(school.id));
    return;
  }
  const confirmed = await confirm({
    type: "warning",
    title: t("offline.receipts.offTitle"),
    description: t("offline.receipts.offDescription"),
    confirmLabel: t("offline.receipts.offAction"),
  });
  if (confirmed) await run(() => releaseReceipts(school.id));
}
</script>

<template>
  <section
    v-if="current"
    class="space-y-4"
  >
    <UPageCard
      variant="naked"
      :title="t('offline.receipts.section')"
      :description="t('offline.receipts.description')"
    />

    <UPageCard variant="subtle">
      <USwitch
        :model-value="isOn"
        :label="t('offline.receipts.switch', { school: current.name })"
        :description="isOn ? t('offline.receipts.left', { count: left ?? 0 }, left ?? 0) : t('offline.receipts.off')"
        :loading="pending"
        :disabled="!online || pending"
        @update:model-value="change"
      />
    </UPageCard>
  </section>
</template>
