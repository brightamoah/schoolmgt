<script lang="ts" setup>
// Custom hand-drawn ink vignettes for public portal sections; Nuxt UI has no illustration library.
const { variant = "classroom" } = defineProps<{
  variant?: "classroom" | "admissions" | "support";
}>();
</script>

<template>
  <svg
    v-if="variant === 'classroom'"
    viewBox="0 0 240 130"
    fill="none"
    aria-hidden="true"
    class="doodle-draw pointer-events-none select-none overflow-visible"
  >
    <!-- Baseline -->
    <path
      d="M14 114C78 111 162 111 226 114"
      stroke="currentColor"
      stroke-width="1.25"
      stroke-linecap="round"
      opacity="0.45"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 60ms"
    />

    <!-- Hand-drawn globe -->
    <circle
      cx="72"
      cy="60"
      r="26"
      stroke="currentColor"
      stroke-width="1.6"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 140ms"
    />

    <path
      d="M46 60C62 56 82 56 98 60"
      stroke="var(--ui-primary)"
      stroke-width="1.3"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 240ms"
    />

    <path
      d="M72 34C61 48 61 72 72 86C83 72 83 48 72 34Z"
      stroke="currentColor"
      stroke-width="1.25"
      stroke-linecap="round"
      opacity="0.65"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 280ms"
    />

    <path
      d="M52 34C80 28 102 46 92 78C86 95 62 100 48 88"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 320ms"
    />

    <path
      d="M70 94V112M54 112H86"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 380ms"
    />

    <!-- Open textbook -->
    <path
      d="M118 110L123 76C138 72 156 73 168 80C180 73 198 72 213 76L218 110C200 106 182 106 168 112C154 106 136 106 118 110Z"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 200ms"
    />

    <path
      d="M168 80V112"
      stroke="currentColor"
      stroke-width="1.35"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 280ms"
    />

    <path
      d="M134 86C143 84 152 84 159 87M133 95C142 93 151 93 158 96"
      stroke="currentColor"
      stroke-width="1.2"
      stroke-linecap="round"
      opacity="0.55"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 340ms"
    />

    <path
      d="M177 87C185 84 194 84 202 86M177 96C185 93 194 93 203 95"
      stroke="var(--ui-primary)"
      stroke-width="1.3"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 380ms"
    />

    <!-- Orbiting dashed trail + spark -->
    <path
      d="M114 48C136 22 174 18 202 42"
      stroke="var(--ui-primary)"
      stroke-width="1.25"
      stroke-linecap="round"
      stroke-dasharray="3 4"
      opacity="0.7"
    />

    <path
      d="M206 32V42M201 37H211"
      stroke="var(--ui-primary)"
      stroke-width="1.5"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 420ms"
    />
  </svg>

  <svg
    v-else-if="variant === 'admissions'"
    viewBox="0 0 240 130"
    fill="none"
    aria-hidden="true"
    class="doodle-draw pointer-events-none select-none overflow-visible"
  >
    <!-- Baseline -->
    <path
      d="M16 114C82 112 162 112 224 114"
      stroke="currentColor"
      stroke-width="1.25"
      stroke-linecap="round"
      opacity="0.45"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 60ms"
    />

    <!-- Schoolhouse archway -->
    <path
      d="M36 112V62L82 34L128 62V112"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 140ms"
    />

    <path
      d="M26 67L82 30L138 67"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 200ms"
    />

    <!-- Clock gable -->
    <circle
      cx="82"
      cy="58"
      r="9"
      stroke="var(--ui-primary)"
      stroke-width="1.4"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 280ms"
    />

    <path
      d="M82 54V58L85 60"
      stroke="var(--ui-primary)"
      stroke-width="1.35"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 340ms"
    />

    <!-- Door arch -->
    <path
      d="M66 112V90C66 81 98 81 98 90V112"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 260ms"
    />

    <!-- Flag pennant -->
    <path
      d="M82 30V12L104 18L82 24"
      stroke="var(--ui-primary)"
      stroke-width="1.45"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 360ms"
    />

    <!-- Checklist clipboard (right) -->
    <path
      d="M156 44H212V112H156V44Z"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 220ms"
    />

    <path
      d="M172 38H196V48H172V38Z"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 300ms"
    />

    <path
      d="M166 64L170 68L176 60M182 64H202"
      stroke="var(--ui-primary)"
      stroke-width="1.45"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 360ms"
    />

    <path
      d="M166 82L170 86L176 78M182 82H200"
      stroke="var(--ui-primary)"
      stroke-width="1.45"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 420ms"
    />

    <path
      d="M166 99L170 103L176 95M182 99H196"
      stroke="currentColor"
      stroke-width="1.3"
      stroke-linecap="round"
      stroke-linejoin="round"
      opacity="0.6"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 470ms"
    />
  </svg>

  <svg
    v-else
    viewBox="0 0 240 130"
    fill="none"
    aria-hidden="true"
    class="doodle-draw pointer-events-none select-none overflow-visible"
  >
    <!-- Baseline -->
    <path
      d="M16 114C82 112 162 112 224 114"
      stroke="currentColor"
      stroke-width="1.25"
      stroke-linecap="round"
      opacity="0.45"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 60ms"
    />

    <!-- Open envelope -->
    <path
      d="M42 64H132V112H42V64Z"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 140ms"
    />

    <path
      d="M42 64L87 92L132 64"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 220ms"
    />

    <!-- Letter peeking out -->
    <path
      d="M54 64V36H120V64"
      stroke="var(--ui-primary)"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 280ms"
    />

    <path
      d="M66 48H108M66 56H96"
      stroke="var(--ui-primary)"
      stroke-width="1.3"
      stroke-linecap="round"
      opacity="0.85"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 350ms"
    />

    <!-- Speech bubble with checkmark -->
    <path
      d="M148 34C148 25 157 20 176 20C196 20 206 25 206 38C206 51 196 56 176 56H164L150 66L154 54C150 49 148 43 148 34Z"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 240ms"
    />

    <path
      d="M168 38L175 44L188 32"
      stroke="var(--ui-primary)"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 380ms"
    />

    <!-- Curved dashed connector -->
    <path
      d="M136 86C158 84 176 76 184 62"
      stroke="var(--ui-primary)"
      stroke-width="1.25"
      stroke-linecap="round"
      stroke-dasharray="3 4"
      opacity="0.7"
    />
  </svg>
</template>
