<script lang="ts" setup>
// Thin wrapper over UEmpty so every empty state displays a bare Lucide icon (AGENTS.md Rule 7
// forbids UEmpty's default `icon` prop because it wraps the icon in a boxed UAvatar chip).
import type { ButtonProps } from "@nuxt/ui";

const {
  icon = "i-lucide-inbox",
  title,
  description,
  actions,
  size = "md",
} = defineProps<{
  icon?: string;
  title?: string;
  description?: string;
  actions?: ButtonProps[];
  size?: "xs" | "sm" | "md" | "lg" | "xl";
}>();
</script>

<template>
  <UEmpty
    variant="naked"
    :size="size"
    :title="title"
    :description="description"
    :actions="actions"
    :ui="{
      header: 'max-w-md',
      title: 'mt-1 text-base font-semibold tracking-tight text-highlighted',
      description: 'text-sm text-muted text-pretty',
    }"
  >
    <template #leading>
      <UIcon
        :name="icon"
        class="text-primary/80"
        :class="size === 'sm' || size === 'xs' ? 'size-7' : 'size-10'"
      />
    </template>

    <template
      v-if="$slots.actions"
      #actions
    >
      <slot name="actions" />
    </template>
  </UEmpty>
</template>
