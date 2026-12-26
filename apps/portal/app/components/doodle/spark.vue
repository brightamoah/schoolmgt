<script lang="ts" setup>
// Custom hand-drawn editorial spark/arrow doodle; Nuxt UI has no organic SVG flourishes.
const { variant = "burst" } = defineProps<{
  variant?: "burst" | "arrow" | "loop" | "squiggle";
}>();
</script>

<template>
  <svg
    v-if="variant === 'burst'"
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    class="doodle-draw pointer-events-none select-none overflow-visible"
  >
    <path
      d="M16 4.5C15.6 8.2 15.8 11.4 16.3 14"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 120ms"
    />

    <path
      d="M25.5 8.5C23.1 10.9 21.1 13.1 19.8 15"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 190ms"
    />

    <path
      d="M27.5 19.2C24.8 19.3 22.3 19.1 20.2 18.6"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 260ms"
    />
  </svg>

  <svg
    v-else-if="variant === 'arrow'"
    viewBox="0 0 88 36"
    fill="none"
    aria-hidden="true"
    class="doodle-draw pointer-events-none select-none overflow-visible"
  >
    <path
      d="M3 26.5C18 11.5 41 6.5 64 14.5C71.5 17.1 77.5 21 83 24"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 280ms"
    />

    <path
      d="M73.5 13.5L83.5 24.2L69.5 26.5"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 460ms"
    />
  </svg>

  <svg
    v-else-if="variant === 'loop'"
    viewBox="0 0 48 32"
    fill="none"
    aria-hidden="true"
    class="doodle-draw pointer-events-none select-none overflow-visible"
  >
    <path
      d="M3 24C11 24 19 20 22 12C24.5 5.5 17.5 3.5 15 9.5C12.5 15.5 20 25 32 23.5C38 22.8 42.5 19.5 45 15.5"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 160ms"
    />
  </svg>

  <svg
    v-else
    viewBox="0 0 96 14"
    fill="none"
    aria-hidden="true"
    class="doodle-draw pointer-events-none select-none overflow-visible"
  >
    <path
      d="M2 8.5C10 2.5 18 2.5 26 8C34 13.5 42 13.5 50 7.5C58 1.5 66 2 74 7.5C82 13 88 11.5 94 6.5"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 150ms"
    />
  </svg>
</template>
