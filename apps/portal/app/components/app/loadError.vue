<script lang="ts" setup>
/** Shown in place of data that could not be loaded: what is missing, why, and a way to try again. */
const { title, error = null } = defineProps<{
  title: string;
  error?: unknown;
}>();
const emit = defineEmits<{ retry: [] }>();

const { t } = useI18n();
const { online } = useOffline();

type Reason = "offline" | "signedOut" | "forbidden" | "missing" | "server";
const reason = computed<Reason>(() => {
  const status = (error as { status?: number } | null)?.status;
  // `useFetch` gives a request that never arrived the status 500.
  if (!status || (!online.value && status >= 500)) return "offline";
  if (status === 401) return "signedOut";
  if (status === 403) return "forbidden";
  return status === 404
    ? "missing"
    : "server";
});
const icons: Record<Reason, string> = {
  offline: "i-lucide-wifi-off",
  signedOut: "i-lucide-log-in",
  forbidden: "i-lucide-lock-keyhole",
  missing: "i-lucide-file-question",
  server: "i-lucide-cloud-off",
};
</script>

<template>
  <div
    role="alert"
    class="flex flex-col items-center gap-5 px-6 py-14 text-center surface in-[[role=dialog]]:border-0 in-[[role=dialog]]:py-6 in-[[role=dialog]]:shadow-none"
  >
    <UIcon
      :name="icons[reason]"
      class="size-10 text-dimmed"
    />

    <div class="max-w-md space-y-1.5">
      <p class="text-base font-semibold text-highlighted">
        {{ title }}
      </p>

      <p class="text-sm text-pretty text-muted">
        {{ t(`common.loadFailed.${reason}`) }}
      </p>
    </div>

    <UButton
      v-if="reason !== 'forbidden'"
      :label="t('common.retry')"
      icon="i-lucide-rotate-cw"
      color="neutral"
      variant="outline"
      @click="emit('retry')"
    />
  </div>
</template>
