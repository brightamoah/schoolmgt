<script lang="ts" setup>
// Nuxt UI's colour picker is always open; this keeps it behind a button, with a way back to the default colour.
const { fallback, fallbackLabel } = defineProps<{
  /** Any CSS colour, shown while no colour was chosen. */
  fallback: string;
  fallbackLabel: string;
}>();
/** `#rrggbb`, or null for the default. */
const model = defineModel<string | null>({ required: true });
const { t } = useI18n();

/** The picker can answer in capitals; the server keeps one spelling. */
const picked = computed<string>({
  get: () => model.value ?? (fallback.startsWith("#")
    ? fallback
    : "#1d4ed8"),
  set: (value) => {
    if (/^#[0-9a-f]{6}$/i.test(value)) model.value = value.toLowerCase();
  },
});
</script>

<template>
  <div class="flex items-center gap-2">
    <UPopover>
      <UButton
        color="neutral"
        variant="outline"
        block
        class="justify-start"
        trailing-icon="i-lucide-chevron-down"
        :ui="{ trailingIcon: 'ms-auto' }"
      >
        <span
          class="size-5 shrink-0 rounded-sm ring ring-default"
          :style="{ backgroundColor: model ?? fallback }"
        />

        <span class="truncate">{{ model ?? fallbackLabel }}</span>
      </UButton>

      <template #content>
        <div class="space-y-3 p-3">
          <UColorPicker v-model="picked" />

          <UInput
            :model-value="model ?? ''"
            :placeholder="picked"
            :maxlength="7"
            :aria-label="t('common.colourCode')"
            class="w-full"
            @update:model-value="picked = String($event)"
          />
        </div>
      </template>
    </UPopover>

    <UButton
      v-if="model"
      :label="t('common.useDefault')"
      color="neutral"
      variant="ghost"
      @click="model = null"
    />
  </div>
</template>
