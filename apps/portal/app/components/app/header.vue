<script lang="ts" setup>
const { t } = useI18n();
const localePath = useLocalePath();
const { name: tenantName } = useTenant();
const {
  loggedIn,
  user,
  signingOut,
  publicLinks,
  accountLinks,
  accountItems,
  signOut,
} = usePortalNavigation();

const initials = computed<string>(() =>
  (user.value?.name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? "")
    .join(""),
);
</script>

<template>
  <UHeader
    :to="localePath('/')"
    mode="slideover"
    :ui="{
      root: 'bg-default/80 backdrop-blur-md border-b border-default',
      left: 'flex items-center gap-4 lg:flex-none',
      center: 'hidden lg:flex flex-1 ml-6',
      right: 'flex items-center justify-end gap-1.5',
    }"
  >
    <template #title>
      <span class="flex items-center gap-2.5">
        <AppLogo class="h-5 w-auto shrink-0" />

        <span class="text-base font-semibold tracking-tight text-highlighted">
          {{ t("app.name") }}
        </span>

        <span
          v-if="tenantName"
          class="hidden max-w-44 truncate border-l border-default pl-2.5 text-sm font-normal text-muted sm:inline"
        >
          {{ tenantName }}
        </span>
      </span>
    </template>

    <UNavigationMenu
      :items="publicLinks"
      variant="link"
      color="neutral"
    />

    <template #right>
      <AppLocaleSwitcher />

      <UColorModeButton
        color="neutral"
        variant="ghost"
        size="sm"
      />

      <UDropdownMenu
        v-if="loggedIn && user"
        :items="accountItems"
        :content="{ align: 'end' }"
      >
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          :aria-label="t('nav.account')"
          class="hidden lg:inline-flex"
        >
          <UAvatar
            :text="initials"
            :alt="user.name"
            size="2xs"
          />

          <span class="max-w-32 truncate">
            {{ user.name }}
          </span>

          <UIcon
            name="i-lucide-chevron-down"
            class="size-4 text-dimmed"
          />
        </UButton>
      </UDropdownMenu>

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
          color="primary"
          size="sm"
          class="hidden lg:inline-flex"
        />
      </template>
    </template>

    <template #body>
      <div class="space-y-6">
        <UNavigationMenu
          :items="publicLinks"
          orientation="vertical"
          variant="link"
          color="neutral"
          class="-mx-2.5"
        />

        <USeparator />

        <div
          v-if="loggedIn && user"
          class="space-y-4"
        >
          <UUser
            :name="user.name"
            :description="user.email"
            :avatar="{ text: initials, alt: user.name }"
          />

          <UNavigationMenu
            :items="accountLinks"
            orientation="vertical"
            color="neutral"
            class="-mx-2.5"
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
          class="grid gap-3"
        >
          <UButton
            :label="t('nav.getStarted')"
            :to="localePath('/auth/signup')"
            color="primary"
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
    </template>
  </UHeader>
</template>
