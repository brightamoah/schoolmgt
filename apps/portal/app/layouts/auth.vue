<script lang="ts" setup>
import type { TabsItem } from "@nuxt/ui";

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const { title, description } = useAppPageMeta();
const { name: tenantName } = useTenant();
const { legalLinks } = usePortalNavigation();

const loginPath = computed<string>(() => localePath("/auth/login"));
const signupPath = computed<string>(() => localePath("/auth/signup"));

const showSwitcher = computed<boolean>(() => {
  const path = route.path.replace(/\/$/, "");
  return path === loginPath.value || path === signupPath.value;
});

const authTabs = computed<TabsItem[]>(() => [
  {
    label: t("common.signIn"),
    icon: "i-lucide-log-in",
    value: "login",
  },
  {
    label: t("auth.signup.submit"),
    icon: "i-lucide-user-plus",
    value: "signup",
  },
]);

const activeTab = computed<string>({
  get: () => (route.path.replace(/\/$/, "") === signupPath.value
    ? "signup"
    : "login"),
  set: (value) => {
    const target = value === "signup"
      ? signupPath.value
      : loginPath.value;
    if (route.path.replace(/\/$/, "") !== target) {
      void navigateTo(target);
    }
  },
});

// Smoothly interpolates card height when switching between Sign in and Create account.
const bodyInner = useTemplateRef<HTMLElement>("bodyInner");
const bodyHeight = ref<number | null>(null);
const heightAnimated = ref<boolean>(false);
let bodyObserver: ResizeObserver | null = null;

const bodyStyle = computed<{ height?: string }>(() =>
  bodyHeight.value === null
    ? {}
    : { height: `${bodyHeight.value}px` },
);

onMounted(() => {
  const inner = bodyInner.value;
  if (!inner) return;
  bodyHeight.value = inner.offsetHeight;
  requestAnimationFrame(() => {
    heightAnimated.value = true;
  });
  bodyObserver = new ResizeObserver(() => {
    const next = inner.offsetHeight;
    if (next > 0) bodyHeight.value = next;
  });
  bodyObserver.observe(inner);
});

onBeforeUnmount(() => {
  bodyObserver?.disconnect();
  bodyObserver = null;
});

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
      <div class="top-3 sticky flex flex-col px-8 xl:px-12 py-6 xl:py-8 rounded-2xl h-[calc(100dvh-1.5rem)] overflow-y-auto panel-ink">
        <div class="flex flex-col flex-1 justify-between gap-6 mx-auto w-full max-w-xl min-h-0">
          <div class="shrink-0">
            <ULink
              :to="localePath('/')"
              :aria-label="tenantName || t('app.name')"
              class="inline-block rounded-lg max-w-full overflow-hidden"
            >
              <AppLogo
                tone="ink"
                class="block rounded-lg w-auto max-w-full h-9 xl:h-11"
              />
            </ULink>
          </div>

          <div class="flex flex-col flex-1 justify-center gap-5 min-h-0">
            <div class="space-y-3.5">
              <p
                class="inline-flex items-center gap-2 px-3 py-1 border border-ink-accented rounded-full max-w-full font-medium text-ink-default text-xs animate-rise"
                style="--delay: 1"
              >
                <span class="bg-ink-accent rounded-full size-1.5 shrink-0" />

                <span class="truncate">{{ tenantName || t("app.tagline") }}</span>
              </p>

              <h1
                class="font-semibold text-ink-highlighted xl:text-[2.5rem] text-3xl leading-[1.08] tracking-[-0.03em] animate-rise"
                style="--delay: 2"
              >
                {{ t("auth.panel.title") }}

                <span class="inline-block relative text-ink-accent">
                  {{ t("auth.panel.accent") }}

                  <DoodleUnderline class="-bottom-1.5 left-0 absolute w-full h-3 text-ink-accent" />
                </span>
              </h1>
            </div>

            <div class="relative w-full max-w-md">
              <DoodleSpark
                variant="loop"
                class="-top-3 right-0 absolute opacity-70 w-10 text-ink-accent"
              />

              <DoodleAuthScene class="block w-auto max-w-full h-auto max-h-[min(15rem,30dvh)] text-ink-default" />
            </div>
          </div>

          <div class="space-y-3.5 shrink-0">
            <ul class="gap-5 grid grid-cols-3 pt-4 border-ink-default border-t">
              <li
                v-for="highlight in highlights"
                :key="highlight.key"
                class="space-y-1.5"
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
        <div class="flex items-center gap-4 min-w-0">
          <ULink
            :to="localePath('/')"
            :aria-label="tenantName || t('app.name')"
            class="lg:hidden inline-flex items-center rounded-md overflow-hidden"
          >
            <AppLogo class="block rounded-md w-auto max-w-32 sm:max-w-40 h-8 sm:h-9" />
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
          <UTabs
            v-if="showSwitcher"
            v-model="activeTab"
            :items="authTabs"
            :content="false"
            color="primary"
            variant="pill"
            size="md"
            class="w-full"
            :ui="{
              list: 'border border-default bg-muted/50',
              indicator: 'duration-300 ease-out-expo shadow-button',
              trigger: 'cursor-pointer text-xs sm:text-sm',
            }"
          />

          <div
            class="-mx-1 -my-1 px-1 py-1 overflow-hidden"
            :class="heightAnimated ? 'transition-[height] duration-300 ease-out-expo' : ''"
            :style="bodyStyle"
          >
            <div
              ref="bodyInner"
              class="space-y-6"
            >
              <Transition
                name="auth-swap"
                mode="out-in"
              >
                <div
                  v-if="title"
                  :key="title"
                  class="space-y-1.5"
                >
                  <h2 class="font-semibold text-highlighted text-2xl tracking-tight">
                    {{ title }}
                  </h2>

                  <p
                    v-if="description"
                    class="text-muted text-sm"
                  >
                    {{ description }}
                  </p>
                </div>
              </Transition>

              <slot />
            </div>
          </div>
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
