<script lang="ts" setup>
/** Tells people at the top of the page that a form they left still has their work. */
const { title } = defineProps<{ title: string }>();
const emit = defineEmits<{ resume: []; discard: [] }>();

const { t } = useI18n();
</script>

<template>
  <Teleport
    defer
    to="#page-notices"
  >
    <UAlert
      color="primary"
      variant="subtle"
      icon="i-lucide-file-pen-line"
      :title="title"
      :description="t('drafts.notice')"
      orientation="horizontal"
      class="animate-fade"
      :actions="[
        { label: t('drafts.discard'), color: 'neutral', variant: 'ghost', onClick: () => emit('discard') },
        { label: t('drafts.resume'), color: 'primary', onClick: () => emit('resume') },
      ]"
    />
  </Teleport>
</template>
