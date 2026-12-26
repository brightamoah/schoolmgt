<script lang="ts" setup>
export interface SummaryItem {
  key: string;
  label: string;
  value: string;
  /** Shows a coloured status icon before the value. */
  status?: "success" | "warning";
}

const { title, to, linkLabel, items, loading = false } = defineProps<{
  title: string;
  to: string;
  linkLabel: string;
  items: SummaryItem[];
  loading?: boolean;
}>();
</script>

<template>
  <section class="flex flex-col surface">
    <header class="flex items-center justify-between gap-3 border-b border-default px-5 py-3.5">
      <h3 class="font-semibold text-highlighted">
        {{ title }}
      </h3>

      <UButton
        :label="linkLabel"
        :to="to"
        color="neutral"
        variant="link"
        size="sm"
        trailing-icon="i-lucide-arrow-right"
        class="-me-2"
      />
    </header>

    <dl
      v-auto-animate
      class="flex-1 divide-y divide-default"
    >
      <template v-if="loading">
        <div
          v-for="row in 4"
          :key="row"
          class="flex items-center justify-between gap-4 px-5 py-3.5"
        >
          <USkeleton class="h-4 w-24" />

          <USkeleton class="h-4 w-36" />
        </div>
      </template>

      <template v-else>
        <div
          v-for="item in items"
          :key="item.key"
          class="flex items-center justify-between gap-4 px-5 py-3.5 text-sm transition-colors hover:bg-muted/40"
        >
          <dt class="text-muted">
            {{ item.label }}
          </dt>

          <dd class="flex min-w-0 items-center gap-1.5 text-right font-medium tabular-nums text-highlighted">
            <UIcon
              v-if="item.status"
              :name="item.status === 'success' ? 'i-lucide-circle-check' : 'i-lucide-circle-alert'"
              class="size-4 shrink-0"
              :class="item.status === 'success' ? 'text-success' : 'text-warning'"
            />

            <span class="truncate">{{ item.value }}</span>
          </dd>
        </div>
      </template>
    </dl>
  </section>
</template>
