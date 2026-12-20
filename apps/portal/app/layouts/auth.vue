<script lang="ts" setup>
const { t } = useI18n();
const { title, description } = useAppPageMeta();
const { name: tenantName } = useTenant();

const highlights = computed<string[]>(() => [
  t("auth.highlights.secure"),
  t("auth.highlights.institution"),
  t("auth.highlights.multilingual"),
]);
</script>

<template>
  <div class="flex min-h-screen flex-col bg-default">
    <AppHeader />

    <UMain class="flex-1">
      <UContainer class="py-12 sm:py-20">
        <div class="grid items-start gap-12 lg:grid-cols-2 lg:gap-24">
          <section class="hidden space-y-8 lg:block lg:pt-6">
            <div class="space-y-4">
              <p class="font-mono text-xs uppercase tracking-wider text-primary">
                {{ tenantName || t("app.name") }}
              </p>

              <h1 class="max-w-md text-4xl font-semibold tracking-tight text-highlighted sm:text-5xl">
                {{ title }}
              </h1>

              <p
                v-if="description"
                class="max-w-md text-lg text-muted"
              >
                {{ description }}
              </p>
            </div>

            <ul class="space-y-3 border-t border-default pt-8">
              <li
                v-for="highlight in highlights"
                :key="highlight"
                class="flex items-center gap-3"
              >
                <UIcon
                  name="i-lucide-check"
                  class="size-4 shrink-0 text-primary"
                />

                <span class="text-muted">
                  {{ highlight }}
                </span>
              </li>
            </ul>
          </section>

          <section class="mx-auto w-full max-w-md space-y-6 lg:mx-0 lg:justify-self-end">
            <UPageHeader
              v-if="title"
              class="lg:hidden"
              :title="title"
              :description="description"
              :ui="{
                root: 'border-none py-0',
                title: 'text-3xl font-semibold tracking-tight',
              }"
            />

            <slot />
          </section>
        </div>
      </UContainer>
    </UMain>

    <AppFooter />
  </div>
</template>
