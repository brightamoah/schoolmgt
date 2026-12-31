<script lang="ts" setup>
/** The last changes the school took from this device, so people can check that their work arrived. */
const FIRST = 5;

const { t, locale } = useI18n();
const { sentChanges } = useOffline();

const all = ref<boolean>(false);
const shown = computed(() => (all.value
  ? sentChanges.value
  : sentChanges.value.slice(0, FIRST)));
</script>

<template>
  <section class="space-y-4">
    <UPageCard
      variant="naked"
      :title="t('offline.sent.title')"
      :description="t('offline.sent.description')"
    />

    <ul
      v-auto-animate
      class="surface divide-y divide-default rounded-xl"
    >
      <li
        v-for="item in shown"
        :key="item.id"
        class="flex gap-3 px-4 py-3 sm:px-5"
      >
        <UIcon
          name="i-lucide-check"
          class="mt-0.5 size-5 shrink-0 text-success"
        />

        <div class="min-w-0 space-y-0.5">
          <p class="break-words font-medium text-highlighted">
            {{ item.name }}
            <span class="font-normal text-muted">· {{ t(changeLabelKey(item)) }}</span>
          </p>

          <p class="text-sm text-dimmed">
            {{ t("offline.sent.at", { time: formatDateTime(item.sentAt, locale) }) }}
          </p>
        </div>
      </li>
    </ul>

    <UButton
      v-if="sentChanges.length > FIRST"
      :label="t(all ? 'common.showLess' : 'offline.sent.all', { count: sentChanges.length })"
      color="neutral"
      variant="ghost"
      size="sm"
      @click="all = !all"
    />
  </section>
</template>
