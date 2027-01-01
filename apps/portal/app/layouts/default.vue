<script lang="ts" setup>
const { title, description, isFullWidth, widthClass } = useAppPageMeta();
const { t } = useI18n();
const localePath = useLocalePath();
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-default">
    <AppHeader />

    <UMain class="flex-1">
      <slot v-if="isFullWidth" />

      <template v-else>
        <Transition
          name="page"
          mode="out-in"
        >
          <section
            v-if="title"
            :key="title"
            class="border-b border-default bg-muted/35"
          >
            <UContainer class="py-12 sm:py-16">
              <div
                class="mx-auto space-y-4"
                :class="widthClass"
              >
                <div class="flex items-center gap-2 text-xs text-muted">
                  <ULink
                    :to="localePath('/')"
                    class="inline-flex items-center gap-1.5 transition-colors hover:text-highlighted"
                  >
                    <UIcon
                      name="i-lucide-arrow-left"
                      class="size-3.5"
                    />

                    <span>{{ t("app.name") }}</span>
                  </ULink>

                  <span
                    class="text-dimmed"
                    aria-hidden="true"
                  >
                    /
                  </span>

                  <span class="truncate text-highlighted">
                    {{ title }}
                  </span>
                </div>

                <h1 class="type-page-title text-highlighted">
                  {{ title }}
                </h1>

                <p
                  v-if="description"
                  class="type-lead max-w-2xl text-muted sm:text-lg"
                >
                  {{ description }}
                </p>
              </div>
            </UContainer>
          </section>
        </Transition>

        <UContainer class="py-12 sm:py-16">
          <div
            class="mx-auto space-y-12"
            :class="widthClass"
          >
            <slot />
          </div>
        </UContainer>
      </template>
    </UMain>

    <AppFooter />

    <AppScrollToTop />
  </div>
</template>
