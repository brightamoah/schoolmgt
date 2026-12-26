<script lang="ts" setup>
import type { GradingScheme } from "@athena/contracts";

const { scheme, isDefault = false, levels = [] } = defineProps<{
  scheme: GradingScheme;
  isDefault?: boolean;
  /** Names of the levels that use this scheme instead of the school's. */
  levels?: string[];
}>();

const { t } = useI18n();
</script>

<template>
  <span
    v-if="isDefault || scheme.locked || scheme.version > 1 || levels.length > 0"
    class="flex flex-wrap gap-1.5"
  >
    <UBadge
      v-if="isDefault"
      :label="t('assessment.settings.schemes.default')"
      color="primary"
      variant="subtle"
    />

    <UBadge
      v-for="level in levels"
      :key="level"
      :label="level"
      color="neutral"
      variant="subtle"
    />

    <UBadge
      v-if="scheme.version > 1"
      :label="t('assessment.settings.schemes.version', { version: scheme.version })"
      color="neutral"
      variant="outline"
    />

    <UBadge
      v-if="scheme.locked"
      :label="t('assessment.settings.schemes.inUse')"
      icon="i-lucide-lock"
      color="neutral"
      variant="outline"
    />
  </span>
</template>
