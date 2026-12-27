<script lang="ts" setup>
/** How far a bulk job is, then how many worked and why the others did not. */
const { done, total, running, failures } = defineProps<{
  done: number;
  total: number;
  running: boolean;
  failures: { name: string; reason: string }[];
}>();
const emit = defineEmits<{ stop: []; close: [] }>();

const { t } = useI18n();
const succeeded = computed<number>(() => done - failures.length);
</script>

<template>
  <div
    class="space-y-5"
    aria-live="polite"
  >
    <div class="space-y-2">
      <p class="flex items-center gap-2 text-base font-semibold text-highlighted">
        <UIcon
          v-if="!running"
          :name="failures.length > 0 ? 'i-lucide-triangle-alert' : 'i-lucide-circle-check'"
          class="size-5"
          :class="failures.length > 0 ? 'text-warning' : 'text-success'"
        />
        {{ running ? t("bulk.running", { done, total }) : t("bulk.finished", { count: succeeded, total }) }}
      </p>

      <UProgress
        :model-value="done"
        :max="total"
        :color="!running && failures.length > 0 ? 'warning' : 'primary'"
      />

      <p
        v-if="running"
        class="text-sm text-muted"
      >
        {{ t("bulk.keepOpen") }}
      </p>
    </div>

    <section
      v-if="failures.length > 0"
      class="space-y-2"
    >
      <h3 class="text-sm font-semibold text-highlighted">
        {{ t("bulk.failed", { count: failures.length }, failures.length) }}
      </h3>

      <ul class="max-h-64 divide-y divide-default overflow-y-auto border-y border-default text-sm">
        <li
          v-for="(failure, index) in failures"
          :key="index"
          class="grid gap-1 py-2 sm:grid-cols-2 sm:gap-4"
        >
          <span class="font-medium text-default">{{ failure.name }}</span>

          <span class="text-muted">{{ failure.reason }}</span>
        </li>
      </ul>
    </section>

    <div class="flex justify-end">
      <UButton
        v-if="running"
        :label="t('bulk.stop')"
        color="neutral"
        variant="outline"
        @click="emit('stop')"
      />

      <UButton
        v-else
        :label="t('common.close')"
        @click="emit('close')"
      />
    </div>
  </div>
</template>
