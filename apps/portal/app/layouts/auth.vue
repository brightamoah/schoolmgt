<script lang="ts" setup>
const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const { title, description } = useAppPageMeta();
const { name: tenantName, host: tenantHost } = useTenant();
const url = useRequestURL();
const { legalLinks } = usePortalNavigation();

const loginPath = computed<string>(() => localePath("/auth/login"));
const signupPath = computed<string>(() => localePath("/auth/signup"));

const showSwitcher = computed<boolean>(() => {
  const path = route.path.replace(/\/$/, "");
  return path === loginPath.value || path === signupPath.value;
});

const isLogin = computed<boolean>(() => route.path.replace(/\/$/, "") === loginPath.value);

const highlights = computed(() => [
  {
    key: "secure",
    icon: "i-lucide-shield-check",
    label: t("auth.highlights.secure"),
  },
  {
    key: "institution",
    icon: "i-lucide-building-2",
    label: t("auth.highlights.institution"),
  },
  {
    key: "multilingual",
    icon: "i-lucide-languages",
    label: t("auth.highlights.multilingual"),
  },
]);
</script>

<template>
  <div class="grid lg:grid-cols-2 bg-muted/35 dark:bg-default min-h-dvh">
    <!-- Left showcase column: framed ink panel with optically aligned edges -->
    <aside class="hidden lg:block p-3">
      <div class="top-3 sticky flex flex-col px-8 xl:px-12 py-8 xl:py-10 rounded-2xl h-[calc(100dvh-1.5rem)] overflow-hidden panel-ink">
        <div class="flex flex-col justify-between mx-auto w-full max-w-xl h-full">
          <div class="flex justify-between items-center gap-4">
            <ULink
              :to="localePath('/')"
              :aria-label="tenantName || t('app.name')"
              class="inline-block rounded-lg max-w-[65%] overflow-hidden"
            >
              <AppLogo
                tone="ink"
                class="block rounded-lg w-auto max-w-full h-14 xl:h-16"
              />
            </ULink>

            <span class="text-ink-muted text-xs truncate">
              {{ tenantHost || url.host }}
            </span>
          </div>

          <div class="space-y-6 my-auto py-4">
            <div class="space-y-4">
              <p
                class="inline-flex items-center gap-2 px-3 py-1 border border-ink-accented rounded-full font-medium text-ink-default text-xs animate-rise"
                style="--delay: 1"
              >
                <span class="bg-ink-accent rounded-full size-1.5" />

                <span>{{ tenantName || t("app.tagline") }}</span>
              </p>

              <h1
                class="font-semibold text-ink-highlighted xl:text-[2.65rem] text-3xl leading-[1.08] tracking-[-0.03em] animate-rise"
                style="--delay: 2"
              >
                {{ t("auth.panel.title") }}

                <span class="inline-block relative text-ink-accent">
                  {{ t("auth.panel.accent") }}

                  <DoodleUnderline class="-bottom-1.5 left-0 absolute w-full h-3 text-ink-accent" />
                </span>
              </h1>

              <p
                class="max-w-md text-ink-muted text-sm xl:text-base leading-relaxed animate-rise"
                style="--delay: 3"
              >
                {{ t("auth.panel.description") }}
              </p>
            </div>

            <div class="relative w-full max-w-lg">
              <DoodleSpark
                variant="loop"
                class="-top-3 right-0 absolute opacity-70 w-11 text-ink-accent"
              />

              <DoodleAuthScene class="w-full text-ink-default" />
            </div>
          </div>

          <div class="space-y-4">
            <ul class="gap-5 grid grid-cols-3 pt-5 border-ink-default border-t">
              <li
                v-for="highlight in highlights"
                :key="highlight.key"
                class="space-y-2"
              >
                <UIcon
                  :name="highlight.icon"
                  class="size-5 text-ink-accent"
                />

                <p class="text-ink-default text-xs leading-relaxed">
                  {{ highlight.label }}
                </p>
              </li>
            </ul>

            <p class="text-ink-dimmed text-xs">
              {{ t("footer.poweredBy") }}
            </p>
          </div>
        </div>
      </div>
    </aside>

    <!-- Right form column -->
    <main class="flex flex-col min-h-dvh">
      <header class="flex justify-between items-center gap-3 px-4 sm:px-10 h-16 shrink-0">
        <div class="flex min-w-0 items-center gap-4">
          <ULink
            :to="localePath('/')"
            :aria-label="tenantName || t('app.name')"
            class="lg:hidden inline-flex items-center rounded-md overflow-hidden"
          >
            <AppLogo class="block rounded-md w-auto max-w-36 sm:max-w-48 h-10 sm:h-12" />
          </ULink>

          <ULink
            :to="localePath('/')"
            class="hidden lg:inline-flex items-center gap-1.5 text-muted hover:text-highlighted text-sm transition-colors"
          >
            <UIcon
              name="i-lucide-arrow-left"
              class="size-4"
            />

            <span>{{ t("auth.backToPortal") }}</span>
          </ULink>
        </div>

        <div class="flex items-center gap-1.5">
          <AppLocaleSwitcher />

          <UColorModeButton
            color="neutral"
            variant="ghost"
            size="sm"
          />
        </div>
      </header>

      <!-- Top-anchored optical offset so switching Sign in / Create account never jumps -->
      <div class="flex flex-1 justify-center px-4 sm:px-10 pt-5 sm:pt-10 lg:pt-[clamp(2rem,7vh,5rem)] pb-10 sm:pb-12">
        <div class="self-start space-y-6 p-5 sm:p-9 w-full max-w-120 surface">
          <div
            v-if="showSwitcher"
            class="relative grid grid-cols-2 bg-muted/50 p-1 border border-default rounded-lg"
            role="tablist"
          >
            <span
              aria-hidden="true"
              class="left-1 absolute inset-y-1 bg-default shadow-xs rounded-md ring ring-default/80 w-[calc(50%-0.25rem)] transition-transform duration-300 ease-out-expo pointer-events-none"
              :class="isLogin ? 'translate-x-0' : 'translate-x-full'"
            />

            <ULink
              :to="loginPath"
              role="tab"
              :aria-selected="isLogin"
              class="z-10 relative truncate px-2 sm:px-3 py-1.5 rounded-md font-medium text-xs sm:text-sm text-center transition-colors duration-200"
              :class="isLogin ? 'text-highlighted' : 'text-muted hover:text-highlighted'"
            >
              {{ t("common.signIn") }}
            </ULink>

            <ULink
              :to="signupPath"
              role="tab"
              :aria-selected="!isLogin"
              class="z-10 relative truncate px-2 sm:px-3 py-1.5 rounded-md font-medium text-xs sm:text-sm text-center transition-colors duration-200"
              :class="!isLogin ? 'text-highlighted' : 'text-muted hover:text-highlighted'"
            >
              {{ t("auth.signup.submit") }}
            </ULink>
          </div>

          <div
            v-if="title"
            v-auto-animate
            class="space-y-1.5"
          >
            <h2
              :key="title"
              class="font-semibold text-highlighted text-2xl tracking-tight"
            >
              {{ title }}
            </h2>

            <p
              v-if="description"
              :key="description"
              class="text-muted text-sm"
            >
              {{ description }}
            </p>
          </div>

          <slot />
        </div>
      </div>

      <footer class="flex flex-wrap justify-center items-center gap-x-6 gap-y-2 px-6 sm:px-10 py-5 text-muted text-xs">
        <ULink
          v-for="link in legalLinks"
          :key="String(link.to)"
          :to="link.to"
          class="hover:text-highlighted transition-colors"
        >
          {{ link.label }}
        </ULink>
      </footer>
    </main>
  </div>
</template>
