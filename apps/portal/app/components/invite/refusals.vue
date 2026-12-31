<script lang="ts" setup>
import type { InvitationRefusal } from "@athena/contracts";

/** Who could not be invited, and why. */
const { refused, title } = defineProps<{
  refused: { name: string; code: InvitationRefusal }[];
  title?: string;
}>();

const { t } = useI18n();
</script>

<template>
  <UAlert
    color="warning"
    variant="subtle"
    icon="i-lucide-triangle-alert"
    :title="title ?? t('people.invitations.refused', { count: refused.length }, refused.length)"
  >
    <template #description>
      <ul class="max-h-48 space-y-1 overflow-y-auto">
        <li
          v-for="(item, index) in refused"
          :key="index"
        >
          <span class="font-medium">{{ item.name }}</span>: {{ t(`apiErrors.${item.code}`) }}
        </li>
      </ul>
    </template>
  </UAlert>
</template>
