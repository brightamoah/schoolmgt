<script lang="ts" setup>
// Custom hand-drawn underline accent; Nuxt UI has no organic SVG ink accents.
</script>

<template>
  <svg
    viewBox="0 0 220 14"
    fill="none"
    preserveAspectRatio="none"
    aria-hidden="true"
    class="doodle-draw pointer-events-none select-none overflow-visible"
  >
    <path
      d="M2 9.5C38 4.2 84 2.4 132 3.8C166 4.8 194 6.6 218 5.4"
      stroke="currentColor"
      stroke-width="2.2"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 140ms"
    />

    <path
      d="M14 12.2C56 8.4 114 7.2 164 8.6C184 9.2 199 10.1 212 9.6"
      stroke="currentColor"
      stroke-width="1.35"
      stroke-linecap="round"
      stroke-linejoin="round"
      opacity="0.55"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 260ms"
    />
  </svg>
</template>
