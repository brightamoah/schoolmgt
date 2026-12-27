<script lang="ts" setup>
import type { Announcement } from "@athena/contracts";

const { announcement } = defineProps<{ announcement: Announcement }>();

const { t, locale } = useI18n();
</script>

<template>
  <article class="space-y-2">
    <div class="flex items-start justify-between gap-3">
      <h3 class="flex min-w-0 items-center gap-2 type-card-title text-highlighted">
        <UIcon
          v-if="announcement.pinned"
          name="i-lucide-pin"
          class="size-4 shrink-0 text-primary"
          :aria-label="t('announcements.pinned')"
        />
        {{ announcement.title }}
      </h3>

      <slot name="actions" />
    </div>

    <p class="text-sm whitespace-pre-line text-default">
      {{ announcement.body }}
    </p>

    <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
      {{ [formatDate(announcement.created_at, locale), announcement.target_name].filter(Boolean).join(" · ") }}
      <slot name="facts" />
    </p>
  </article>
</template>
