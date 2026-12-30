<script setup lang="ts">
const {
  fallbackOnly = false,
  fit = "contain",
  variant = "full",
  tone = "default",
} = defineProps<{
  /** Always render the default Athena mark (used in logo upload empty preview and console). */
  fallbackOnly?: boolean;
  /** How an uploaded logo image fills its container. */
  fit?: "contain" | "cover";
  /** Full lockup with the Athena name, or icon mark only (collapsed sidebar, compact headers). */
  variant?: "full" | "mark";
  /** Use `ink` on always-dark `.panel-ink` surfaces so contrast stays high in both colour modes. */
  tone?: "default" | "ink";
}>();

const { t } = useI18n();
const { logoUrl, name: tenantName } = useTenant();

// Falls back to the Athena mark when the image cannot be shown, for example after its link expired.
const image = useTemplateRef<HTMLImageElement>("image");
const failedUrl = ref<string | null>(null);
const customLogo = computed<string | null>(() =>
  fallbackOnly || logoUrl.value === failedUrl.value
    ? null
    : logoUrl.value);

const accentFill = computed<string>(() =>
  tone === "ink"
    ? "var(--ink-accent)"
    : "var(--ui-primary)");

const inkClass = computed<string>(() =>
  tone === "ink"
    ? "text-ink-highlighted"
    : "text-highlighted");

onMounted(() => {
  // The error event may have fired before the page became interactive.
  if (image.value?.complete && image.value.naturalWidth === 0) failedUrl.value = logoUrl.value;
});
</script>

<template>
  <img
    v-if="customLogo"
    ref="image"
    :src="customLogo"
    :alt="tenantName || t('app.name')"
    :class="fit === 'cover' ? 'object-cover' : 'object-contain'"
    @error="failedUrl = logoUrl"
  >

  <svg
    v-else-if="variant === 'mark'"
    xmlns="http://www.w3.org/2000/svg"
    viewBox="4 3 56 56"
    preserveAspectRatio="xMidYMid meet"
    fill="none"
    aria-hidden="true"
    :class="inkClass"
  >
    <path
      d="M30.1 8.8Q32 4.8 33.9 8.8L47.8 39.4Q48.3 40.5 47.1 40.3L41.2 39.3Q40.2 39.1 39.8 38.2L32.5 21.6Q32 20.4 31.5 21.6L24.2 38.2Q23.8 39.1 22.8 39.3L16.9 40.3Q15.7 40.5 16.2 39.4Z"
      fill="currentColor"
    />

    <circle
      cx="32"
      cy="35.6"
      r="3.6"
      :fill="accentFill"
    />

    <path
      d="M14.3 43.9Q23.4 41.6 30.1 46.8Q30.6 47.2 30.6 47.9L30.6 54.8Q30.6 55.8 29.7 55.3Q22.0 50.6 10.9 53.1Q9.5 53.4 10.1 52.1L13.4 44.7Q13.7 44.0 14.3 43.9Z"
      :fill="accentFill"
    />

    <path
      d="M49.7 43.9Q40.6 41.6 33.9 46.8Q33.4 47.2 33.4 47.9L33.4 54.8Q33.4 55.8 34.3 55.3Q42.0 50.6 53.1 53.1Q54.5 53.4 53.9 52.1L50.6 44.7Q50.3 44.0 49.7 43.9Z"
      :fill="accentFill"
    />
  </svg>

  <svg
    v-else
    xmlns="http://www.w3.org/2000/svg"
    viewBox="8 5 168 52"
    preserveAspectRatio="xMidYMid meet"
    fill="none"
    aria-hidden="true"
    :class="inkClass"
  >
    <path
      d="M30.1 8.8Q32 4.8 33.9 8.8L47.8 39.4Q48.3 40.5 47.1 40.3L41.2 39.3Q40.2 39.1 39.8 38.2L32.5 21.6Q32 20.4 31.5 21.6L24.2 38.2Q23.8 39.1 22.8 39.3L16.9 40.3Q15.7 40.5 16.2 39.4Z"
      fill="currentColor"
    />

    <circle
      cx="32"
      cy="35.6"
      r="3.6"
      :fill="accentFill"
    />

    <path
      d="M14.3 43.9Q23.4 41.6 30.1 46.8Q30.6 47.2 30.6 47.9L30.6 54.8Q30.6 55.8 29.7 55.3Q22.0 50.6 10.9 53.1Q9.5 53.4 10.1 52.1L13.4 44.7Q13.7 44.0 14.3 43.9Z"
      :fill="accentFill"
    />

    <path
      d="M49.7 43.9Q40.6 41.6 33.9 46.8Q33.4 47.2 33.4 47.9L33.4 54.8Q33.4 55.8 34.3 55.3Q42.0 50.6 53.1 53.1Q54.5 53.4 53.9 52.1L50.6 44.7Q50.3 44.0 49.7 43.9Z"
      :fill="accentFill"
    />

    <text
      x="56"
      y="44.5"
      fill="currentColor"
      font-family="var(--font-sans, Inter, ui-sans-serif, system-ui, sans-serif)"
      font-size="37"
      font-weight="600"
      letter-spacing="-1.2"
    >
      Athena
    </text>
  </svg>
</template>
