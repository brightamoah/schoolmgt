<script lang="ts" setup>
import type { Invitation } from "@athena/contracts";

const { t, locale } = useI18n();
const localePath = useLocalePath();
const { can } = usePermissions();

const canManagePeople = computed<boolean>(() => can("people.manage"));

const { data: dashboard, loading } = useDashboard();
const people = computed(() => dashboard.value?.people ?? null);

const pendingList = computed<Invitation[]>(() => people.value?.recent_invitations ?? []);
const pendingCount = computed<number>(() => people.value?.pending_invitations ?? 0);

const stats = computed(() => [
  {
    key: "staff",
    label: t("admin.dashboard.people.staff"),
    value: people.value?.staff ?? 0,
    to: "/people",
  },
  {
    key: "guardians",
    label: t("admin.dashboard.people.guardians"),
    value: people.value?.guardians ?? 0,
    to: "/people",
  },
  {
    key: "pending",
    label: t("admin.dashboard.people.pending"),
    value: pendingCount.value,
    to: "/people/invitations",
  },
]);
</script>

<template>
  <section class="surface overflow-hidden">
    <header class="flex items-center justify-between gap-3 border-b border-default px-5 py-3.5">
      <div class="flex items-center gap-2.5">
        <UIcon
          name="i-lucide-users"
          class="size-4 shrink-0 text-primary"
        />

        <h3 class="font-semibold text-highlighted">
          {{ t("admin.dashboard.people.title") }}
        </h3>
      </div>

      <UButton
        :label="t('admin.dashboard.manage')"
        :to="localePath('/people')"
        color="neutral"
        variant="link"
        size="sm"
        trailing-icon="i-lucide-arrow-right"
        class="-me-2"
      />
    </header>

    <dl class="grid grid-cols-3 divide-x divide-default border-b border-default">
      <NuxtLink
        v-for="stat in stats"
        :key="stat.key"
        :to="localePath(stat.to)"
        class="min-w-0 space-y-1 px-3 py-3 sm:px-5 sm:py-4 transition-colors hover:bg-elevated/60"
      >
        <dt class="truncate text-xs text-muted">
          {{ stat.label }}
        </dt>

        <dd class="text-xl font-semibold tabular-nums tracking-tight text-highlighted">
          <USkeleton
            v-if="loading"
            class="h-6 w-8"
          />

          <template v-else>
            {{ stat.value }}
          </template>
        </dd>
      </NuxtLink>
    </dl>

    <ul
      v-if="loading"
      class="divide-y divide-default"
    >
      <li
        v-for="row in 2"
        :key="row"
        class="flex items-center justify-between gap-3 px-5 py-3.5"
      >
        <div class="space-y-1.5">
          <USkeleton class="h-4 w-36" />

          <USkeleton class="h-3 w-48" />
        </div>

        <USkeleton class="h-5 w-20" />
      </li>
    </ul>

    <ul
      v-else-if="pendingList.length > 0"
      class="divide-y divide-default"
    >
      <li
        v-for="invite in pendingList"
        :key="invite.id"
        class="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-muted/40"
      >
        <div class="min-w-0 flex-1 space-y-0.5">
          <p class="truncate text-sm font-medium text-highlighted">
            {{ invite.name }}
          </p>

          <p class="truncate text-xs text-muted">
            {{ invite.email }}
          </p>
        </div>

        <div class="flex shrink-0 items-center gap-2.5">
          <UBadge
            :label="t(`roles.${invite.role}`)"
            color="neutral"
            variant="subtle"
            size="sm"
          />

          <span class="text-[11px] text-dimmed">
            {{ t("admin.dashboard.people.expires", { time: formatRelativeTime(invite.expires_at, locale) }) }}
          </span>
        </div>
      </li>
    </ul>

    <div
      v-else
      class="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
    >
      <p class="text-sm text-muted">
        {{ t("admin.dashboard.people.noPending") }}
      </p>

      <UButton
        v-if="canManagePeople"
        :label="t('admin.dashboard.people.invite')"
        :to="localePath('/people/invitations')"
        icon="i-lucide-send"
        color="neutral"
        variant="outline"
        size="sm"
      />
    </div>
  </section>
</template>
