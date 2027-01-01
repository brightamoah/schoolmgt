<script lang="ts" setup>
const {
  dayNightImageUrlLight,
  dayNightImageUrlDark,
  alt = "",
  size = 48,
} = defineProps<{
  dayNightImageUrlLight: string;
  dayNightImageUrlDark: string;
  alt?: string;
  size?: number;
}>();
</script>

<template>
  <UColorModeImage
    :light="dayNightImageUrlLight"
    :dark="dayNightImageUrlDark"
    :width="size"
    :height="size"
    :alt="alt"
    class="size-11 sm:size-15 object-contain shrink-0"
  />
</template>
