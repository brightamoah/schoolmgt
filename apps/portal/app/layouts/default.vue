<script lang="ts" setup>
const { title, description, isFullWidth, widthClass } = useAppPageMeta();
</script>

<template>
  <div class="flex min-h-screen flex-col bg-default">
    <AppHeader />

    <UMain class="flex-1">
      <slot v-if="isFullWidth" />

      <UContainer
        v-else
        class="py-12 sm:py-16"
      >
        <div
          class="mx-auto space-y-10"
          :class="widthClass"
        >
          <UPageHeader
            v-if="title"
            :title="title"
            :description="description"
            :ui="{
              root: 'border-none py-0',
              title: 'text-3xl font-semibold tracking-tight sm:text-4xl',
            }"
          />

          <slot />
        </div>
      </UContainer>
    </UMain>

    <AppFooter />
  </div>
</template>
