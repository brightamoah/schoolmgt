<script lang="ts" setup>
/** Pages meant for paper: no menus around them, so several sheets print one after another. */
</script>

<template>
  <main class="min-h-screen bg-muted p-4 sm:p-8 print:min-h-0 print:bg-transparent print:p-0">
    <slot />
  </main>
</template>
