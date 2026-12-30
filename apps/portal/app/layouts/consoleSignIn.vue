<script lang="ts" setup>
/** Signing in to the owner console, before anybody is known. */
const { t } = useI18n();
const { title, description } = useAppPageMeta();
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-muted/35 dark:bg-default">
    <header class="flex h-16 items-center justify-between gap-3 px-4 sm:px-8">
      <div class="flex items-center gap-3">
        <AppLogo
          fallback-only
          variant="mark"
          class="h-8 w-auto"
        />

        <span class="text-sm font-medium text-highlighted">{{ t("console.name") }}</span>
      </div>

      <div class="flex items-center gap-1">
        <AppLocaleSwitcher />

        <UColorModeButton
          color="neutral"
          variant="ghost"
          size="sm"
        />
      </div>
    </header>

    <main class="flex flex-1 justify-center px-4 pt-5 pb-10 sm:pt-[clamp(2rem,10vh,6rem)]">
      <div class="surface w-full max-w-md space-y-6 self-start p-5 sm:p-8">
        <div class="space-y-1.5">
          <h1 class="text-2xl font-semibold tracking-tight text-highlighted">
            {{ title }}
          </h1>

          <p
            v-if="description"
            class="text-sm text-muted"
          >
            {{ description }}
          </p>
        </div>

        <slot />
      </div>
    </main>
  </div>
</template>
