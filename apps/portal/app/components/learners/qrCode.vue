<script lang="ts" setup>
import { renderSVG } from "uqr";

/**
 * Opens the learner's record. It holds only an address: whoever scans it must sign in and be allowed to
 * see the learner. Nuxt UI has no QR code.
 */
const { learnerId, name } = defineProps<{ learnerId: string; name: string }>();

const { t } = useI18n();
const baseUrl = useTenantBaseUrl();
const src = computed<string>(() =>
  `data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(`${baseUrl.value}/learners/${learnerId}`, { border: 1 }))}`);
</script>

<template>
  <img
    :src="src"
    :alt="t('learners.idCard.qrAlt', { name })"
    class="aspect-square"
  >
</template>
