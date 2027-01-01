<script lang="ts" setup>
import { useWindowScroll } from "@vueuse/core";

const { t, locale } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const { name: tenantName } = useTenant();
const { y: scrollY } = useWindowScroll();
const {
  loggedIn,
  user,
  signingOut,
  publicLinks,
  accountLinks,
  accountItems,
  signOut,
} = usePortalNavigation();

const siteName = computed<string>(() => tenantName.value || t("app.name"));
const scrolled = computed<boolean>(() => scrollY.value > 12);

const initials = computed<string>(() =>
  generateInitials(user.value?.name ?? ""),
);

const navRail = useTemplateRef<HTMLElement>("navRail");
const pillLeft = ref<number>(0);
const pillWidth = ref<number>(0);
const pillVisible = ref<boolean>(false);
const pillAnimated = ref<boolean>(false);

const pillStyle = computed<Record<string, string>>(() => ({
  width: `${pillWidth.value}px`,
  transform: `translate3d(${pillLeft.value}px, 0, 0)`,
  opacity: pillVisible.value ? "1" : "0",
}));

let railObserver: ResizeObserver | null = null;

function measurePill(enableAnimation = false) {
  const rail = navRail.value;
  if (!rail) return;
  const activeEl = rail.querySelector<HTMLElement>("[data-active]");
  if (!activeEl) {
    pillVisible.value = false;
    return;
  }
  const railRect = rail.getBoundingClientRect();
  const activeRect = activeEl.getBoundingClientRect();
  if (activeRect.width === 0) return;
  pillLeft.value = activeRect.left - railRect.left - rail.clientLeft;
  pillWidth.value = activeRect.width;
  pillVisible.value = true;
  if (enableAnimation && !pillAnimated.value) {
    requestAnimationFrame(() => {
      pillAnimated.value = true;
    });
  }
}

watch([
  () => route.fullPath,
  locale,
], async () => {
  await nextTick();
  measurePill(true);
});

onMounted(() => {
  measurePill(true);
  const rail = navRail.value;
  if (!rail) return;
  railObserver = new ResizeObserver(() => measurePill(true));
  railObserver.observe(rail);
  void document.fonts?.ready.then(() => measurePill(true));
});

onBeforeUnmount(() => {
  railObserver?.disconnect();
  railObserver = null;
});
</script>

<template>
  <UHeader
    :to="localePath('/')"
    :title="siteName"
    mode="slideover"
    :class="scrolled ? 'border-default bg-default/95 shadow-surface' : 'border-default/60 bg-default/80'"
    class="transition-[background-color,border-color,box-shadow] duration-200"
    :ui="{
      root: 'h-16 sm:h-[4.25rem] backdrop-blur-md',
      left: 'min-w-0',
      center: 'hidden lg:flex items-center justify-center',
      right: 'flex items-center justify-end gap-2',
      title: 'flex min-w-0 shrink-0 items-center',
      content: 'w-[74vw] max-w-80 sm:max-w-80',
      overlay: 'bg-inverted/35 backdrop-blur-[1px]',
      header: 'px-4 gap-2',
      body: 'p-4',
    }"
  >
    <template #title>
      <AppLogo class="block h-8 w-auto max-w-36 shrink-0 rounded-md sm:h-9 sm:max-w-44 md:h-9 md:max-w-48" />

      <span class="sr-only">{{ siteName }}</span>
    </template>

    <!-- Segmented floating nav pill rail with smoothly gliding primary indicator -->
    <div
      ref="navRail"
      class="relative inline-flex items-center rounded-full border border-default bg-muted/60 p-1 shadow-xs"
    >
      <span
        aria-hidden="true"
        class="pointer-events-none absolute top-1 bottom-1 left-0 rounded-full bg-primary shadow-button"
        :class="pillAnimated ? 'transition-[transform,width,opacity] duration-300 ease-[var(--ease-out-expo)]' : ''"
        :style="pillStyle"
      />

      <UNavigationMenu
        :items="publicLinks"
        variant="pill"
        color="primary"
        :ui="{
          root: 'relative z-10 inline-flex',
          list: 'inline-flex items-center gap-0.5',
          item: 'py-0',
          link: 'gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium text-toned transition-colors duration-200 hover:text-highlighted before:inset-0 before:rounded-full before:transition-colors before:duration-200 hover:before:bg-default/80 data-active:text-inverted data-active:before:bg-transparent data-active:hover:before:bg-transparent',
          linkLeadingIcon: 'size-4 shrink-0 text-dimmed transition-colors duration-200 group-hover:text-highlighted group-data-active:text-inverted',
        }"
      />
    </div>

    <template #right>
      <div class="inline-flex items-center rounded-lg border border-default/80 bg-muted/40 p-0.5">
        <AppLocaleSwitcher />

        <UColorModeButton
          color="neutral"
          variant="ghost"
          size="sm"
        />
      </div>

      <template v-if="loggedIn && user">
        <UButton
          :label="t('nav.dashboard')"
          :to="localePath('/dashboard')"
          size="sm"
          icon="i-lucide-layout-dashboard"
          class="hidden lg:inline-flex"
        />

        <UDropdownMenu
          arrow
          :items="accountItems"
          :content="{ align: 'end' }"
        >
          <UAvatar
            size="md"
            class="cursor-pointer"
            :text="initials"
            :alt="user.name"
            :style="{ backgroundColor: generateColor(user.id) }"
            :ui="{
              fallback: 'text-ink-highlighted',
            }"
          />
        </UDropdownMenu>
      </template>

      <template v-else>
        <UButton
          :label="t('common.signIn')"
          :to="localePath('/auth/login')"
          color="neutral"
          variant="outline"
          size="sm"
          class="hidden lg:inline-flex"
        />

        <UButton
          :label="t('nav.getStarted')"
          :to="localePath('/auth/signup')"
          trailing-icon="i-lucide-arrow-right"
          size="sm"
          class="hidden lg:inline-flex"
        />
      </template>
    </template>

    <template #body>
      <div class="flex h-full flex-col justify-between gap-6">
        <div class="space-y-6">
          <UNavigationMenu
            :items="publicLinks"
            orientation="vertical"
            variant="pill"
            color="primary"
            :ui="{
              list: 'space-y-1',
              link: 'gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-toned transition-colors duration-200 before:inset-0 before:rounded-lg before:transition-colors before:duration-200 hover:text-highlighted hover:before:bg-muted data-active:text-inverted data-active:before:bg-primary data-active:before:shadow-xs',
              linkLeadingIcon: 'size-4 shrink-0 text-dimmed transition-colors duration-200 group-hover:text-highlighted group-data-active:text-inverted',
            }"
          />

          <USeparator />

          <div
            v-if="loggedIn && user"
            class="space-y-4"
          >
            <UUser
              :name="user.name"
              :description="user.email"
              :avatar="{
                text: initials,
                alt: user.name,
                style: { backgroundColor: generateColor(user.id) },
                ui: {
                  fallback: 'text-ink-highlighted',
                },
              }"
            />

            <UNavigationMenu
              :items="accountLinks"
              orientation="vertical"
              variant="pill"
              color="primary"
              class="-mx-1"
            />

            <UButton
              :label="t('common.signOut')"
              :loading="signingOut"
              icon="i-lucide-log-out"
              color="neutral"
              variant="outline"
              block
              @click="signOut"
            />
          </div>

          <div
            v-else
            class="grid gap-2.5"
          >
            <UButton
              :label="t('nav.getStarted')"
              :to="localePath('/auth/signup')"
              trailing-icon="i-lucide-arrow-right"
              block
            />

            <UButton
              :label="t('common.signIn')"
              :to="localePath('/auth/login')"
              color="neutral"
              variant="outline"
              block
            />
          </div>
        </div>
      </div>
    </template>
  </UHeader>
</template>
