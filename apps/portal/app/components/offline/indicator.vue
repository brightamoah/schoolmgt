<script lang="ts" setup>
/** Only there when something is not up to date, so it never becomes background noise. */
const { t } = useI18n();
const localePath = useLocalePath();
const { online, sending, changes, attention, needsSignIn, needsPin, available, loadPack } = useOffline();

// This button is on every signed-in page, so what offline pages need is loaded wherever somebody works.
const { current } = useCurrentInstitution();
const route = useRoute();
onMounted(() => {
  watch([
    current,
    available,
    () => route.path,
  ], ([school, ready]) => {
    if (school && ready) void loadPack(school.id, school.timezone);
  }, { immediate: true });
});

type State = { icon: string; label: string; color: "neutral" | "warning" | "error" | "info"; spin?: boolean };

const state = computed<State | null>(() => {
  const count = changes.value.length;
  if (attention.value.length > 0) {
    return {
      icon: "i-lucide-triangle-alert",
      label: t("offline.indicator.attention", { count: attention.value.length }, attention.value.length),
      color: "error",
    };
  }
  if (needsPin.value || (needsSignIn.value && count > 0)) {
    return {
      icon: "i-lucide-lock",
      label: t(needsPin.value
        ? "offline.indicator.pin"
        : "offline.indicator.signIn"),
      color: "warning",
    };
  }
  if (!online.value) {
    return {
      icon: "i-lucide-cloud-off",
      label: count > 0
        ? t("offline.indicator.offlineWaiting", { count }, count)
        : t("offline.indicator.offline"),
      color: "warning",
    };
  }
  if (count > 0) {
    return {
      icon: "i-lucide-refresh-cw",
      label: t(sending.value
        ? "offline.indicator.sending"
        : "offline.indicator.waiting", { count }, count),
      color: "info",
      spin: sending.value,
    };
  }
  return null;
});
</script>

<template>
  <!-- The server never knows what is on a device. -->
  <ClientOnly>
    <UTooltip
      v-if="state"
      :text="state.label"
    >
      <UButton
        :to="localePath('/settings/offline')"
        :icon="state.icon"
        :color="state.color"
        :aria-label="state.label"
        variant="soft"
        size="sm"
        class="max-md:min-h-9 max-md:min-w-9 justify-center"
        :ui="{ leadingIcon: state.spin ? 'animate-spin' : '' }"
      >
        <span class="hidden xl:inline">{{ state.label }}</span>

        <span
          v-if="changes.length > 0"
          class="tabular-nums xl:hidden"
        >{{ attention.length || changes.length }}</span>
      </UButton>
    </UTooltip>
  </ClientOnly>
</template>
