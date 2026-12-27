<script lang="ts" setup>
// Custom hand-drawn editorial SVG illustrations for portal pages; Nuxt UI has no illustration library.
const { variant = "community" } = defineProps<{
  variant?: "community" | "shield" | "workspace" | "scroll" | "compass";
}>();
</script>

<template>
  <svg
    v-if="variant === 'community'"
    viewBox="0 0 280 155"
    fill="none"
    aria-hidden="true"
    class="doodle-draw pointer-events-none select-none overflow-visible"
  >
    <!-- Community: school bell, connected people nodes, notebook, and mortarboard -->
    <!-- Baseline -->
    <path
      d="M14 138C92 134 192 134 266 138"
      stroke="currentColor"
      stroke-width="1.4"
      stroke-linecap="round"
      opacity="0.4"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 60ms"
    />

    <!-- Dotted connecting arcs between people nodes -->
    <path
      d="M52 72C94 34 186 34 228 72"
      stroke="var(--ui-primary)"
      stroke-width="1.35"
      stroke-linecap="round"
      stroke-dasharray="4 5"
      opacity="0.7"
    />

    <path
      d="M78 100C112 72 168 72 202 100"
      stroke="currentColor"
      stroke-width="1.2"
      stroke-linecap="round"
      stroke-dasharray="3 4"
      opacity="0.45"
    />

    <!-- School bell (top center) -->
    <path
      d="M122 58C122 40 130 30 140 30C150 30 158 40 158 58L164 68H116L122 58Z"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 140ms"
    />

    <path
      d="M135 68C135 73 145 73 145 68"
      stroke="var(--ui-primary)"
      stroke-width="1.75"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 240ms"
    />

    <path
      d="M140 24V30"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 200ms"
    />

    <!-- Bell sound lines -->
    <path
      d="M108 42L114 46M105 54H112M172 42L166 46M175 54H168"
      stroke="var(--ui-primary)"
      stroke-width="1.6"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 300ms"
    />

    <!-- Left person node (learner) -->
    <circle
      cx="54"
      cy="86"
      r="10"
      stroke="currentColor"
      stroke-width="1.75"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 180ms"
    />

    <path
      d="M36 122C36 106 44 100 54 100C64 100 72 106 72 122"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 250ms"
    />

    <!-- Right person node (guardian / staff) -->
    <circle
      cx="226"
      cy="86"
      r="10"
      stroke="currentColor"
      stroke-width="1.75"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 220ms"
    />

    <path
      d="M208 122C208 106 216 100 226 100C236 100 244 106 244 122"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 290ms"
    />

    <!-- Center open notebook -->
    <path
      d="M98 132L103 98C118 94 130 96 140 103C150 96 162 94 177 98L182 132C165 128 152 129 140 135C128 129 115 128 98 132Z"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 260ms"
    />

    <path
      d="M140 103V135"
      stroke="var(--ui-primary)"
      stroke-width="1.5"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 340ms"
    />

    <!-- Notebook lines -->
    <path
      d="M111 108C119 106 126 106 132 109M110 118C118 116 125 116 131 119M149 109C156 106 163 106 170 108M149 119C156 116 163 116 171 118"
      stroke="currentColor"
      stroke-width="1.25"
      stroke-linecap="round"
      opacity="0.55"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 390ms"
    />

    <!-- Small star accents -->
    <path
      d="M36 42V50M32 46H40M244 36V44M240 40H248"
      stroke="var(--ui-primary)"
      stroke-width="1.6"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 420ms"
    />
  </svg>

  <svg
    v-else-if="variant === 'shield'"
    viewBox="0 0 260 140"
    fill="none"
    aria-hidden="true"
    class="doodle-draw pointer-events-none select-none overflow-visible"
  >
    <!-- Shield: security shield with keyhole, custom domain signpost, sealed envelope -->
    <!-- Baseline -->
    <path
      d="M14 124C86 121 174 121 246 124"
      stroke="currentColor"
      stroke-width="1.35"
      stroke-linecap="round"
      opacity="0.4"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 60ms"
    />

    <!-- Protective dotted orbit -->
    <path
      d="M38 78C38 26 98 14 134 26C174 14 226 32 224 80"
      stroke="var(--ui-primary)"
      stroke-width="1.3"
      stroke-linecap="round"
      stroke-dasharray="4 5"
      opacity="0.65"
    />

    <!-- Center hand-drawn security shield -->
    <path
      d="M128 24L164 38V68C164 92 148 108 128 118C108 108 92 92 92 68V38L128 24Z"
      stroke="currentColor"
      stroke-width="1.85"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 140ms"
    />

    <!-- Keyhole inside shield -->
    <circle
      cx="128"
      cy="62"
      r="8"
      stroke="var(--ui-primary)"
      stroke-width="1.75"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 260ms"
    />

    <path
      d="M125 70L123 86H133L131 70"
      stroke="var(--ui-primary)"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 320ms"
    />

    <!-- Custom domain signpost (left) -->
    <path
      d="M54 122V58"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 200ms"
    />

    <path
      d="M32 62H74L80 71L74 80H32V62Z"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 280ms"
    />

    <path
      d="M40 71H66"
      stroke="var(--ui-primary)"
      stroke-width="1.5"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 360ms"
    />

    <!-- Sealed envelope (right) -->
    <path
      d="M180 76H234V112H180V76Z"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 220ms"
    />

    <path
      d="M180 76L207 96L234 76"
      stroke="currentColor"
      stroke-width="1.55"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 300ms"
    />

    <circle
      cx="207"
      cy="96"
      r="4.5"
      stroke="var(--ui-primary)"
      stroke-width="1.6"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 390ms"
    />
  </svg>

  <svg
    v-else-if="variant === 'workspace'"
    viewBox="0 0 260 135"
    fill="none"
    aria-hidden="true"
    class="doodle-draw pointer-events-none select-none overflow-visible"
  >
    <!-- Workspace: desk lamp with light rays, calendar with checkmarks, mug, pencil -->
    <!-- Desk line -->
    <path
      d="M14 120C84 117 176 117 246 120"
      stroke="currentColor"
      stroke-width="1.4"
      stroke-linecap="round"
      opacity="0.45"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 60ms"
    />

    <!-- Desk lamp (left) -->
    <path
      d="M36 118H70M53 118L44 76L76 46"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 140ms"
    />

    <path
      d="M68 42L88 30L98 52L76 58L68 42Z"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 220ms"
    />

    <!-- Lamp dashed rays -->
    <path
      d="M92 60L106 86M102 52L122 68M82 64L82 92"
      stroke="var(--ui-primary)"
      stroke-width="1.35"
      stroke-linecap="round"
      stroke-dasharray="3 4"
      opacity="0.8"
    />

    <!-- Calendar (center) -->
    <path
      d="M116 46H186V116H116V46Z"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 200ms"
    />

    <path
      d="M116 64H186M134 38V52M168 38V52"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 280ms"
    />

    <!-- Calendar checkmarks -->
    <path
      d="M128 80L132 84L139 76M149 80L153 84L160 76M128 99L132 103L139 95"
      stroke="var(--ui-primary)"
      stroke-width="1.65"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 350ms"
    />

    <path
      d="M150 99H172M168 80H174"
      stroke="currentColor"
      stroke-width="1.35"
      stroke-linecap="round"
      opacity="0.55"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 400ms"
    />

    <!-- Coffee mug (right) -->
    <path
      d="M202 84H232V110C232 115 227 118 217 118C207 118 202 115 202 110V84Z"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 240ms"
    />

    <path
      d="M232 90H239C244 90 244 106 239 106H232"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 320ms"
    />

    <path
      d="M210 74C212 68 208 64 211 58M222 74C224 68 220 64 223 58"
      stroke="var(--ui-primary)"
      stroke-width="1.35"
      stroke-linecap="round"
      opacity="0.75"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 390ms"
    />
  </svg>

  <svg
    v-else-if="variant === 'scroll'"
    viewBox="0 0 220 130"
    fill="none"
    aria-hidden="true"
    class="doodle-draw pointer-events-none select-none overflow-visible"
  >
    <!-- Scroll: legal document with checkmark seal, fountain pen nib, flourish -->
    <path
      d="M16 116C76 113 144 113 204 116"
      stroke="currentColor"
      stroke-width="1.35"
      stroke-linecap="round"
      opacity="0.4"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 60ms"
    />

    <!-- Document sheet -->
    <path
      d="M46 22H124L142 40V112H46V22Z"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 140ms"
    />

    <path
      d="M124 22V40H142"
      stroke="currentColor"
      stroke-width="1.65"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 220ms"
    />

    <!-- Text lines -->
    <path
      d="M62 48H110M62 62H126M62 76H122M62 90H94"
      stroke="currentColor"
      stroke-width="1.45"
      stroke-linecap="round"
      opacity="0.6"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 280ms"
    />

    <!-- Checkmark seal -->
    <circle
      cx="118"
      cy="94"
      r="11"
      stroke="var(--ui-primary)"
      stroke-width="1.7"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 340ms"
    />

    <path
      d="M113 94L117 98L124 90"
      stroke="var(--ui-primary)"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 410ms"
    />

    <!-- Fountain pen nib (right) -->
    <path
      d="M168 38L188 74L174 96L158 76L168 38Z"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 240ms"
    />

    <path
      d="M168 38L174 68"
      stroke="var(--ui-primary)"
      stroke-width="1.5"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 340ms"
    />

    <circle
      cx="174"
      cy="70"
      r="2.8"
      stroke="var(--ui-primary)"
      stroke-width="1.5"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 400ms"
    />
  </svg>

  <svg
    v-else
    viewBox="0 0 260 150"
    fill="none"
    aria-hidden="true"
    class="doodle-draw pointer-events-none select-none overflow-visible"
  >
    <!-- Compass: compass rose, winding dotted trail, map landmarks (for error pages) -->
    <!-- Winding trail -->
    <path
      d="M20 118C56 126 74 86 112 94C146 102 158 134 202 122C222 116 234 102 242 90"
      stroke="var(--ui-primary)"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-dasharray="4 6"
      opacity="0.75"
    />

    <!-- Compass circle -->
    <circle
      cx="130"
      cy="68"
      r="42"
      stroke="currentColor"
      stroke-width="1.85"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 140ms"
    />

    <circle
      cx="130"
      cy="68"
      r="34"
      stroke="currentColor"
      stroke-width="1.15"
      stroke-dasharray="3 4"
      opacity="0.45"
    />

    <!-- Compass ticks -->
    <path
      d="M130 20V28M130 108V116M82 68H90M170 68H178"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 240ms"
    />

    <!-- Compass needle -->
    <path
      d="M130 40L138 68L130 96L122 68L130 40Z"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 300ms"
    />

    <path
      d="M130 40L138 68H122L130 40Z"
      stroke="var(--ui-primary)"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 360ms"
    />

    <circle
      cx="130"
      cy="68"
      r="3.5"
      stroke="var(--ui-primary)"
      stroke-width="1.6"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 420ms"
    />

    <!-- Small pin / X destination marker -->
    <path
      d="M236 74L246 84M246 74L236 84"
      stroke="var(--ui-primary)"
      stroke-width="1.85"
      stroke-linecap="round"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 420ms"
    />

    <path
      d="M28 54V62M24 58H32M210 38V46M206 42H214"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      opacity="0.55"
      pathLength="1"
      class="doodle-stroke"
      style="--stroke-delay: 450ms"
    />
  </svg>
</template>
