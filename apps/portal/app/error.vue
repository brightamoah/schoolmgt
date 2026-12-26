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
          :ui="{ statusCode: 'animate-rise font-semibold tracking-tight text-primary', statusMessage: 'animate-rise [--delay:1]', message: 'animate-rise [--delay:2]', links: 'animate-rise [--delay:3]' }"
        >
          <template #leading>
            <DoodleEditorialScene
              variant="compass"
              class="mx-auto mb-2 w-60 text-muted"
            />
          </template>
        </UError>
      </UMain>

      <AppFooter />
    </div>
  </UApp>
</template>
