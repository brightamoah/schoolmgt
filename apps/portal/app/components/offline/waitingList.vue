<script lang="ts" setup>
import type { ChangeState } from "~/lib/device/queue";

/** Records made on this device that the school does not have yet, above the list they will join. */
const { title, items } = defineProps<{
  title: string;
  items: { id: string; title: string; description: string; value?: string; state: ChangeState; to: string }[];
}>();

const { t } = useI18n();
</script>

<template>
  <section class="space-y-3">
    <h2 class="text-base font-semibold text-highlighted">
      {{ title }}
    </h2>

    <ul
      v-auto-animate
      class="surface divide-y divide-default overflow-hidden rounded-xl"
    >
      <li
        v-for="item in items"
        :key="item.id"
      >
        <ULink
          :to="item.to"
          class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-elevated/60 sm:px-5"
        >
          <span class="min-w-0 flex-1 basis-48">
            <span class="block break-words font-medium text-highlighted">{{ item.title }}</span>

            <span class="block break-words text-sm text-muted">{{ item.description }}</span>
          </span>

          <span class="flex items-center gap-3">
            <span
              v-if="item.value"
              class="font-medium tabular-nums text-highlighted"
            >{{ item.value }}</span>

            <UBadge
              :label="t(unsentUi[item.state].label)"
              :color="unsentUi[item.state].color"
              variant="subtle"
              size="sm"
            />
          </span>
        </ULink>
      </li>
    </ul>
  </section>
</template>
