<script lang="ts" setup>
import type { GradingScheme } from "@athena/contracts";

/** A scheme at a glance; choosing it opens every grade (`AssessmentSchemeDetails`). */
const { scheme, isDefault = false, levels = [] } = defineProps<{
  scheme: GradingScheme;
  isDefault?: boolean;
  levels?: string[];
}>();

defineEmits<{ open: [] }>();

const { t } = useI18n();
</script>

<template>
  <UButton
    color="neutral"
    variant="link"
    block
    :aria-label="t('assessment.settings.schemes.view', { name: scheme.name })"
    class="surface hover-lift flex-col items-stretch justify-start gap-4 p-5 text-start"
    @click="$emit('open')"
  >
    <span class="flex items-start justify-between gap-3">
      <span class="type-card-title text-highlighted">{{ scheme.name }}</span>

      <UIcon
        name="i-lucide-chevron-right"
        class="mt-0.5 size-5 shrink-0 text-dimmed"
      />
    </span>

    <AssessmentGradeScale :bands="scheme.bands" />

    <AssessmentSchemeBadges
      :scheme="scheme"
      :is-default="isDefault"
      :levels="levels"
    />
  </UButton>
</template>
