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

const siteName = computed<string>(() => tenantName.value || t("app.name"));

const initials = computed<string>(() =>
  generateInitials(user.value?.name ?? ""),
);
</script>

<template>
  <UHeader
    :to="localePath('/')"
    :title="siteName"
    mode="slideover"
    :ui="{
      left: 'min-w-0',
      title: 'flex min-w-0 shrink-0 items-center',
      content: 'w-[74vw] max-w-80 sm:max-w-80',
      overlay: 'bg-inverted/35 backdrop-blur-[1px]',
      header: 'px-4 gap-2',
      body: 'p-4',
    }"
  >
    <template #title>
      <AppLogo class="block rounded-md w-auto max-w-32 sm:max-w-52 md:max-w-60 h-10 sm:h-12 md:h-14 shrink-0" />

      <span class="sr-only">{{ siteName }}</span>
    </template>

    <UNavigationMenu
      :items="publicLinks"
      variant="link"
      color="neutral"
      :ui="{ link: 'px-3 text-sm font-medium' }"
    />

    <template #right>
      <AppLocaleSwitcher />

      <UColorModeButton
        color="neutral"
        variant="ghost"
        size="sm"
      />

      <USeparator
        orientation="vertical"
        class="hidden lg:flex mx-1.5 h-5"
      />

      <template v-if="loggedIn && user">
        <UButton
          :label="t('nav.dashboard')"
          :to="localePath('/dashboard')"
          size="sm"
          icon="i-lucide:layout-dashboard"
          class="hidden lg:inline-flex"
        />

        <UDropdownMenu
          arrow
          :items="accountItems"
          :content="{ align: 'center' }"
        >
          <UButton
            color="neutral"
            variant="ghost"
            size="sm"
            square
            :aria-label="t('nav.account')"
            class="hidden lg:inline-flex"
          >
            <UAvatar
              size="sm"
              :text="initials"
              :alt="user.name"
              :style="{ backgroundColor: generateColor(user.id) }"
              :ui="{
                fallback: 'text-ink-highlighted',
              }"
            />
          </UButton>
        </UDropdownMenu>
      </template>

      <template v-else>
        <UButton
          :label="t('common.signIn')"
          :to="localePath('/auth/login')"
          color="neutral"
          variant="ghost"
          size="sm"
          class="hidden lg:inline-flex"
        />

        <UButton
          :label="t('nav.getStarted')"
          :to="localePath('/auth/signup')"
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
          class="gap-3 grid"
        >
          <UButton
            :label="t('nav.getStarted')"
            :to="localePath('/auth/signup')"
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
