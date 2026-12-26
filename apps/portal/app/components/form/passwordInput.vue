<script lang="ts" setup>
// Nuxt UI has no password input with a visibility toggle, so this wraps UInput with one.
const { autocomplete = "current-password", minlength } = defineProps<{
  autocomplete?: "current-password" | "new-password";
  minlength?: number;
}>();

const model = defineModel<string>({ required: true });

const { t } = useI18n();
const visible = ref<boolean>(false);
</script>

<template>
  <UInput
    v-model="model"
    :type="visible ? 'text' : 'password'"
    :autocomplete="autocomplete"
    :minlength="minlength"
    icon="i-lucide-lock-keyhole"
    class="w-full"
    :ui="{ trailing: 'pe-1' }"
    required
  >
    <template #trailing>
      <UButton
        color="neutral"
        variant="link"
        size="sm"
        :icon="visible ? 'i-lucide-eye-off' : 'i-lucide-eye'"
        :aria-label="visible ? t('form.password.hide') : t('form.password.show')"
        :aria-pressed="visible"
        @click="visible = !visible"
      />
    </template>
  </UInput>
</template>
