<script lang="ts" setup>
// Outcome screen for auth flows (email sent, verified, password changed). UEmpty puts its icon in
// a filled avatar, which the design rules forbid, so this keeps the icon bare and coloured.
const { icon, title, description, color = "primary" } = defineProps<{
  icon: string;
  title: string;
  description?: string;
  color?: "primary" | "success" | "error" | "warning" | "info";
}>();

const iconClass = computed<string>(() => ({
  primary: "text-primary",
  success: "text-success",
  error: "text-error",
  warning: "text-warning",
  info: "text-info",
})[color]);
</script>

<template>
  <div class="animate-rise space-y-5">
    <div class="animate-pop inline-flex items-start gap-1">
      <UIcon
        :name="icon"
        class="size-10"
        :class="iconClass"
      />

      <DoodleSpark
        v-if="color === 'primary' || color === 'success'"
        variant="burst"
        class="-mt-1.5 size-5 text-primary/70"
      />
    </div>

    <div class="space-y-1.5">
      <h2 class="text-xl font-semibold tracking-tight text-highlighted">
        {{ title }}
      </h2>

      <p
        v-if="description"
        class="text-sm leading-relaxed text-muted"
      >
        {{ description }}
      </p>
    </div>

    <div
      v-if="$slots.default"
      class="flex flex-wrap items-center gap-3 pt-1"
    >
      <slot />
    </div>
  </div>
</template>
