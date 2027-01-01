<script lang="ts" setup>
import type { ModuleKey } from "@athena/contracts";
import { moduleOfPage } from "@athena/contracts";

const { t } = useI18n();
const localePath = useLocalePath();
const { title, showHeading, widthClass } = useAppPageMeta();
const { name: tenantName } = useTenant();
const { sidebarGroups, sidebarGroupOpenValues, sidebarFooterLinks } = usePortalNavigation();

const { user } = useUserSession();
const offlineUse = computed<boolean>(() => canWorkOffline(user.value));

const sidebarOpen = ref<boolean>(false);
const sidebarCollapsed = ref<boolean>(false);
const sidebarScrolled = ref<boolean>(false);

/** The panel scrolls, not the window, so the router cannot put a new page at its top. */
const content = useTemplateRef<HTMLElement>("content");
const scrollContainer = computed<HTMLElement | null>(() =>
  content.value?.closest<HTMLElement>("[data-slot=body]") ?? null);
const route = useRoute();
const { online } = useOffline();
const readsOnly = computed<boolean>(() => !online.value && onlyReadsOffline(route.name));
const { uses } = useModules();
/** The page belongs to a part of the system this school switched off. */
const closedModule = computed<ModuleKey | null>(() => {
  const module = moduleOfPage(route.path.replace(/^\/(?:fr|es)(?=\/)/, ""));
  return module && !uses(module)
    ? module
    : null;
});
const { can } = usePermissions();
/** Somebody who may open this page in another of their schools, but not in the one chosen now. */
const notHere = computed<boolean>(() => {
  const needed = [route.meta.permission ?? []].flat();
  return Boolean(user.value?.rolesPerSchool) && needed.length > 0 && !needed.some(item => can(item));
});
watch(() => route.path, () => {
  scrollContainer.value?.scrollTo({ top: 0 });
}, { flush: "post" });

const openGroups = ref<string[][]>(
  sidebarGroupOpenValues.value.map(values => [...values]),
);

function expandAllNestedMenus() {
  openGroups.value = sidebarGroupOpenValues.value.map(values => [...values]);
}

// Re-open every nested menu whenever the sidebar expands or permission groups hydrate.
watch(sidebarCollapsed, (collapsed) => {
  if (!collapsed) {
    expandAllNestedMenus();
  }
});

watch(sidebarGroupOpenValues, (next, prev) => {
  const signatureChanged = next.length !== prev.length
    || next.some((values, index) => values.join(",") !== prev[index]?.join(","));

  if (signatureChanged && !sidebarCollapsed.value) {
    expandAllNestedMenus();
  }
});
</script>

<template>
  <UDashboardGroup
    unit="rem"
    class="bg-muted/70 dark:bg-default"
  >
    <UDashboardSidebar
      id="portal-sidebar"
      v-model:open="sidebarOpen"
      v-model:collapsed="sidebarCollapsed"
      collapsible
      :default-size="15"
      :min-size="15"
      :max-size="15"
      :collapsed-size="4"
      class="bg-transparent border-none"
      :ui="{
        root: 'transition-[width] duration-300 ease-out-expo will-change-[width] data-[dragging=true]:transition-none overflow-hidden',
        content: 'w-[74vw] max-w-80 sm:max-w-80',
        overlay: 'bg-inverted/35 backdrop-blur-[1px]',
        header: sidebarCollapsed
          ? 'overflow-hidden p-1.5 h-(--ui-header-height) transition-[padding] duration-300 ease-out-expo'
          : 'overflow-hidden px-3.5 h-(--ui-header-height) transition-[padding] duration-300 ease-out-expo',
        body: sidebarCollapsed
          ? 'overflow-x-hidden px-2 py-2.5 gap-1.5 transition-[padding,gap] duration-300 ease-out-expo'
          : 'overflow-x-hidden px-3.5 py-4 gap-3.5 transition-[padding,gap] duration-300 ease-out-expo',
        footer: sidebarCollapsed
          ? 'lg:border-t-0 overflow-hidden px-2 py-2.5 transition-[padding] duration-300 ease-out-expo'
          : 'lg:border-t-0 overflow-hidden px-3.5 py-3 transition-[padding] duration-300 ease-out-expo',
      }"
    >
      <template #header="{ collapsed }">
        <ULink
          :to="localePath('/dashboard')"
          :aria-label="tenantName || t('app.name')"
          class="block flex-1 rounded-lg w-full min-w-0 overflow-hidden"
        >
          <AppLogo
            :variant="collapsed ? 'mark' : 'full'"
            fit="contain"
            class="block rounded-lg transition-[height,max-height] duration-300 ease-out-expo"
            :class="collapsed ? 'h-11 w-full' : ['w-auto max-w-full', sidebarScrolled ? 'h-8' : 'h-9']"
          />
        </ULink>
      </template>

      <template #default="{ collapsed }">
        <AppScrollWatcher v-model:scrolled="sidebarScrolled" />

        <div
          v-for="(group, index) in sidebarGroups"
          :key="group.key"
          class="w-full transition-[padding] duration-300 ease-out-expo"
          :class="index > 0
            ? (collapsed ? 'border-t border-default/60 pt-1.5' : 'border-t border-default/60 pt-3.5')
            : ''"
        >
          <div
            class="grid transition-[grid-template-rows,opacity,margin] duration-250 ease-out-expo"
            :class="collapsed ? 'mb-0 grid-rows-[0fr] opacity-0' : 'mb-1.5 grid-rows-[1fr] opacity-100'"
            :aria-hidden="collapsed || undefined"
          >
            <p class="px-2.5 overflow-hidden text-dimmed whitespace-nowrap type-eyebrow">
              {{ group.label }}
            </p>
          </div>

          <UNavigationMenu
            v-model="openGroups[index]"
            :items="group.items"
            :collapsed="collapsed"
            type="multiple"
            orientation="vertical"
            tooltip
            popover
            :ui="{
              list: 'space-y-1',
              linkLeadingIcon: collapsed ? 'size-5' : 'size-5',
              linkTrailingIcon: 'size-4',
              link: collapsed
                ? 'rounded-lg px-0 py-2.5 lg:py-2 justify-center transition-[color,background-color,box-shadow,padding] duration-250 ease-out-expo data-active:bg-default data-active:shadow-surface data-active:ring data-active:ring-default dark:data-active:bg-elevated'
                : 'rounded-lg px-3 py-2.5 lg:py-2 text-sm gap-2.5 transition-[color,background-color,box-shadow,padding] duration-250 ease-out-expo data-active:bg-default data-active:shadow-surface data-active:ring data-active:ring-default dark:data-active:bg-elevated',
              childList: 'ms-4 mt-1 mb-2 space-y-0.5 border-s border-default/80 ps-2.5 [&_a]:text-[13px]/[20px] lg:[&_a]:py-1.5',
              childLink: 'rounded-md px-2.5 py-2 lg:py-1.5 text-[13px]/[20px]',
              childLinkIcon: 'size-4 mt-0.5',
            }"
          />
        </div>

        <div
          class="mt-auto border-default/60 border-t w-full transition-[padding] duration-300 ease-out-expo"
          :class="collapsed ? 'pt-1.5' : 'pt-3.5'"
        >
          <UNavigationMenu
            :items="sidebarFooterLinks"
            :collapsed="collapsed"
            orientation="vertical"
            tooltip
            :ui="{
              list: 'space-y-1',
              linkLeadingIcon: collapsed ? 'size-5' : 'size-4.5',
              linkTrailingIcon: 'size-4',
              link: collapsed
                ? 'rounded-lg px-0 py-2.5 lg:py-2 justify-center transition-[color,background-color,padding] duration-250 ease-out-expo'
                : 'rounded-lg px-3 py-2.5 lg:py-2 text-sm gap-2.5 transition-[color,background-color,padding] duration-250 ease-out-expo',
            }"
          />
        </div>
      </template>

      <template #footer="{ collapsed }">
        <AppUserMenu :collapsed="collapsed" />
      </template>
    </UDashboardSidebar>

    <AppPageSearch />

    <UDashboardPanel
      id="portal-main"
      class="lg:bg-default dark:lg:bg-elevated/30 lg:shadow-surface lg:my-2 lg:me-2 lg:rounded-xl lg:ring lg:ring-default"
    >
      <template #header>
        <UDashboardNavbar
          :as="{ title: showHeading ? 'h1' : 'span' }"
          :title="title"
          :ui="{ root: 'lg:rounded-t-xl', title: 'truncate text-base sm:text-lg font-semibold tracking-tight text-highlighted', right: 'gap-0.5 sm:gap-1' }"
        >
          <template #leading>
            <UDashboardSidebarCollapse />
          </template>

          <template #right>
            <AppSchoolMenu />

            <UDashboardSearchButton
              :label="t('nav.searchPages')"
              :kbds="['meta', 'K']"
              size="sm"
              class="hidden md:inline-flex me-1 w-48 lg:w-64"
            />

            <UDashboardSearchButton
              collapsed
              :aria-label="t('nav.searchPages')"
              size="sm"
              class="md:hidden justify-center max-md:size-9"
            />

            <OfflineIndicator v-if="offlineUse" />

            <AppRefreshButton />

            <AppLocaleSwitcher />

            <UColorModeButton
              color="neutral"
              variant="ghost"
              size="sm"
              class="justify-center max-md:size-9"
            />
          </template>
        </UDashboardNavbar>
      </template>

      <template #body>
        <div
          ref="content"
          class="space-y-6 pb-4 sm:pb-6 w-full min-w-0"
          :class="widthClass"
        >
          <!-- Filled by the page, such as a form that was left half done. -->
          <div
            id="page-notices"
            class="empty:hidden space-y-3"
          />

          <UAlert
            v-if="readsOnly"
            color="warning"
            variant="subtle"
            icon="i-lucide-cloud-off"
            :title="t('offline.readOnly.title')"
            :description="t('offline.readOnly.description')"
          />

          <AppModuleOff
            v-if="closedModule"
            :module="closedModule"
          />

          <AppEmpty
            v-else-if="notHere"
            icon="i-lucide-lock-keyhole"
            :title="t('permissions.notHere.title')"
            :description="t('permissions.notHere.description')"
            class="surface py-16"
          />

          <slot v-else />
        </div>

        <AppScrollToTop :target="scrollContainer" />
      </template>
    </UDashboardPanel>
  </UDashboardGroup>
</template>
