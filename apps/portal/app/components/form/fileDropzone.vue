<script lang="ts" setup>
// Styled dropzone wrapper around UFileUpload: Nuxt UI's default area variant uses a subtle solid
// border and an avatar chip around the icon; this gives an immediately recognisable dashed upload
// zone with a bare icon (no background) and an explicit browse button.
const {
  accept,
  label,
  description,
  icon = "i-lucide-cloud-upload",
  disabled = false,
  compact = false,
} = defineProps<{
  accept: string;
  label: string;
  description?: string;
  icon?: string;
  disabled?: boolean;
  compact?: boolean;
}>();

const file = defineModel<File | null>({ default: null });
const { t } = useI18n();
</script>

<template>
  <UFileUpload
    v-model="file"
    :accept="accept"
    :label="label"
    :description="description"
    :preview="false"
    :disabled="disabled"
    :ui="{
      base: [
        'group cursor-pointer rounded-xl border-2 border-dashed border-accented bg-muted/35 text-center transition-colors',
        'hover:border-primary/70 hover:bg-primary/5',
        'data-[dragging=true]:border-primary data-[dragging=true]:bg-primary/10',
        compact ? 'min-h-36 px-5 py-6' : 'min-h-48 px-6 py-8',
      ].join(' '),
      wrapper: 'items-center gap-1.5',
      label: 'mt-2 text-sm font-semibold text-highlighted',
      description: 'text-xs text-muted',
      actions: 'mt-3',
    }"
    class="w-full"
  >
    <template #leading>
      <UIcon
        :name="icon"
        class="text-primary transition-transform duration-200 group-hover:-translate-y-0.5"
        :class="compact ? 'size-7' : 'size-9'"
      />
    </template>

    <template #actions="{ open }">
      <UButton
        :label="t('common.browseFiles')"
        icon="i-lucide-folder-open"
        color="neutral"
        variant="outline"
        size="sm"
        :disabled="disabled"
        @click.stop="open()"
      />
    </template>
  </UFileUpload>
</template>
