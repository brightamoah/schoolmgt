<script lang="ts" setup>
const { rows = 3 } = defineProps<{
  rows?: number;
}>();
</script>

<template>
  <div class="space-y-4">
    <div class="space-y-2">
      <USkeleton class="h-5 w-40 max-w-full" />

      <USkeleton class="h-4 w-72 max-w-full" />
    </div>

    <div class="divide-y divide-default surface">
      <div
        v-for="row in rows"
        :key="row"
        class="grid gap-3 p-4 sm:grid-cols-[14rem_1fr] sm:p-5"
      >
        <USkeleton class="h-4 w-28 max-w-full" />

        <USkeleton class="h-9 w-full" />
      </div>
    </div>
  </div>
</template>
