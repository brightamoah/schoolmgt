<script lang="ts" setup>
const { rows = 3 } = defineProps<{
  rows?: number;
}>();
</script>

<template>
  <div class="space-y-4">
    <div class="space-y-2">
      <USkeleton class="h-5 w-40" />

      <USkeleton class="h-4 w-72" />
    </div>

    <div class="divide-y divide-default surface">
      <div
        v-for="row in rows"
        :key="row"
        class="grid gap-3 p-5 sm:grid-cols-[14rem_1fr]"
      >
        <USkeleton class="h-4 w-28" />

        <USkeleton class="h-9 w-full" />
      </div>
    </div>
  </div>
</template>
