<script lang="ts" setup>
const { t } = useI18n();
const { refreshing, remaining, refreshPage } = usePageRefresh();

const countdown = computed<string>(() => formatCountdown(remaining.value));
const label = computed<string>(() =>
  remaining.value > 0
    ? t("common.refreshIn", { time: countdown.value })
    : t("common.refresh"));
</script>

<template>
  <UTooltip :text="label">
    <!-- The span keeps the tooltip working while the button is disabled. -->
    <span class="inline-flex">
      <UButton
        icon="i-lucide-refresh-cw"
        color="neutral"
        variant="ghost"
        size="sm"
        class="max-md:min-h-9 max-md:min-w-9 justify-center"
        :disabled="refreshing || remaining > 0"
        :aria-label="label"
        :ui="{ leadingIcon: refreshing ? 'animate-spin' : '' }"
        @click="refreshPage"
      >
        <span
          v-if="remaining > 0"
          class="tabular-nums"
        >{{ countdown }}</span>
      </UButton>
    </span>
  </UTooltip>
</template>
