<script lang="ts" setup>
/** Asked once: without a PIN nothing can be opened when there is no internet. */
const { t } = useI18n();
const localePath = useLocalePath();
const { available, hasPin, needsPin } = useOffline();

const closed = useCookie<boolean>("athena-pin-hint", {
  default: () => false,
  maxAge: 60 * 60 * 24 * 90,
  sameSite: "lax",
});
const shown = computed<boolean>(() => available.value && !hasPin.value && !needsPin.value && !closed.value);
</script>

<template>
  <UAlert
    v-if="shown"
    color="info"
    variant="subtle"
    icon="i-lucide-cloud-off"
    :title="t('offline.hint.title')"
    :description="t('offline.hint.description')"
    :actions="[{ label: t('offline.pin.set'), to: localePath('/settings/offline'), color: 'info', variant: 'outline' }]"
    close
    @update:open="closed = true"
  />
</template>
