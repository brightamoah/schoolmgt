<script setup lang="ts">
import type { NuxtError } from "#app";

const { error } = defineProps<{
  error: NuxtError;
}>();

const { t } = useI18n();
const localePath = useLocalePath();
</script>

<template>
  <UApp>
    <div class="flex min-h-screen flex-col bg-default">
      <AppHeader />

      <UMain class="flex-1">
        <UError
          as="div"
          :error="error"
          :clear="{ label: t('error.backHome'), color: 'primary', size: 'lg' }"
          :redirect="localePath('/')"
          :ui="{ statusCode: 'font-mono font-semibold' }"
        />
      </UMain>

      <AppFooter />
    </div>
  </UApp>
</template>
