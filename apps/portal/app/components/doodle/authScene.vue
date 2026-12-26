<script lang="ts" setup>
// Custom hand-drawn ink illustration for the auth showcase panel; Nuxt UI has no illustration library.
</script>

<template>
  <svg
    viewBox="0 0 420 225"
    fill="none"
    aria-hidden="true"
    class="doodle-draw pointer-events-none select-none overflow-visible"
  >
    <!-- Subtle horizon baseline -->
    <path
      d="M16 196C112 192 298 192 404 196"
      stroke="currentColor"
      stroke-width="1.45"
      stroke-linecap="round"
      opacity="0.38"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 80ms"
    />

    <!-- Paper airplane trail -->
    <path
      d="M62 90C110 54 168 58 210 78C240 92 268 80 296 46"
      stroke="var(--ink-accent)"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-dasharray="4 5"
      opacity="0.75"
    />

    <!-- Hand-drawn paper airplane -->
    <path
      d="M298 42L348 26L325 69L313 52L298 42Z"
      stroke="var(--ink-accent)"
      stroke-width="1.9"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 260ms"
    />

    <path
      d="M348 26L313 52L316 67L325 61"
      stroke="var(--ink-accent)"
      stroke-width="1.45"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 340ms"
    />

    <!-- Small sketched calendar card (top left) -->
    <path
      d="M72 34H112V68H72V34Z"
      stroke="currentColor"
      stroke-width="1.55"
      stroke-linecap="round"
      stroke-linejoin="round"
      opacity="0.75"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 220ms"
    />

    <path
      d="M72 45H112M82 29V37M102 29V37"
      stroke="currentColor"
      stroke-width="1.45"
      stroke-linecap="round"
      opacity="0.75"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 280ms"
    />

    <path
      d="M84 56L89 61L98 51"
      stroke="var(--ink-accent)"
      stroke-width="1.65"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 360ms"
    />

    <!-- Open notebook (left) -->
    <path
      d="M34 188L42 130C64 124 92 126 114 136C136 126 164 124 186 130L194 188C168 180 138 182 114 192C90 182 60 180 34 188Z"
      stroke="currentColor"
      stroke-width="1.85"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 140ms"
    />

    <path
      d="M114 136L114 192"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 240ms"
    />

    <!-- Notebook ruled lines -->
    <path
      d="M56 144C71 141 86 142 100 146"
      stroke="currentColor"
      stroke-width="1.35"
      stroke-linecap="round"
      opacity="0.6"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 300ms"
    />

    <path
      d="M54 156C70 153 86 154 101 158"
      stroke="currentColor"
      stroke-width="1.35"
      stroke-linecap="round"
      opacity="0.6"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 340ms"
    />

    <path
      d="M52 169C67 166 83 167 96 171"
      stroke="currentColor"
      stroke-width="1.35"
      stroke-linecap="round"
      opacity="0.5"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 380ms"
    />

    <path
      d="M128 146C143 142 158 141 172 144"
      stroke="var(--ink-accent)"
      stroke-width="1.45"
      stroke-linecap="round"
      opacity="0.9"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 340ms"
    />

    <path
      d="M128 158C143 154 158 153 174 156"
      stroke="currentColor"
      stroke-width="1.35"
      stroke-linecap="round"
      opacity="0.6"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 380ms"
    />

    <path
      d="M128 171C141 168 154 167 166 169"
      stroke="currentColor"
      stroke-width="1.35"
      stroke-linecap="round"
      opacity="0.5"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 420ms"
    />

    <!-- Stacked textbooks (right) -->
    <path
      d="M224 192L376 192C380 192 381 169 376 169L224 169C216 169 216 192 224 192Z"
      stroke="currentColor"
      stroke-width="1.85"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 180ms"
    />

    <path
      d="M236 180L364 180"
      stroke="currentColor"
      stroke-width="1.25"
      stroke-linecap="round"
      opacity="0.48"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 280ms"
    />

    <path
      d="M238 169L368 169C372 169 372 146 368 146L238 146C230 146 230 169 238 169Z"
      stroke="currentColor"
      stroke-width="1.85"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 220ms"
    />

    <path
      d="M258 146V169"
      stroke="var(--ink-accent)"
      stroke-width="1.7"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 320ms"
    />

    <path
      d="M270 146V169"
      stroke="var(--ink-accent)"
      stroke-width="1.7"
      stroke-linecap="round"
      opacity="0.72"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 360ms"
    />

    <!-- Graduation cap resting on top book -->
    <path
      d="M304 96L360 118L304 138L248 118L304 96Z"
      stroke="currentColor"
      stroke-width="1.9"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 260ms"
    />

    <path
      d="M271 127V141C271 144.5 288 146.5 304 146.5C320 146.5 337 144.5 337 141V127"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 340ms"
    />

    <path
      d="M304 117L350 123L352 150"
      stroke="var(--ink-accent)"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 420ms"
    />

    <path
      d="M348 151L356 151L355 161L349 161L348 151Z"
      stroke="var(--ink-accent)"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 470ms"
    />

    <!-- Hand-sketched pencil leaning near notebook -->
    <path
      d="M174 118L209 66L218 72L183 124L170 130L174 118Z"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 300ms"
    />

    <path
      d="M202 74L212 81"
      stroke="var(--ink-accent)"
      stroke-width="1.7"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 380ms"
    />

    <!-- Hand-drawn sparks -->
    <path
      d="M44 58V68M39 63H49"
      stroke="var(--ink-accent)"
      stroke-width="1.8"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 400ms"
    />

    <path
      d="M384 86V96M379 91H389"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      opacity="0.65"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 440ms"
    />

    <path
      d="M150 38L153 46L161 49L153 52L150 60L147 52L139 49L147 46L150 38Z"
      stroke="var(--ink-accent)"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      opacity="0.85"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 480ms"
    />
  </svg>
</template>
