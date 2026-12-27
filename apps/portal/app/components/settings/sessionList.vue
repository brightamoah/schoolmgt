<script lang="ts" setup>
import type { AccountSessionItem, AccountSessionListResponse } from "@athena/contracts";

const { t, locale } = useI18n();
const confirm = useConfirm();
const optimistic = useOptimistic();

const { data, status, error, refresh } = useFetch<AccountSessionListResponse>("/api/account/sessions", {
  method: "GET",
  key: "account-sessions",
  lazy: true,
  getCachedData: getCachedFetchData,
});

const loading = computed<boolean>(() => status.value === "pending" && !data.value);

const sessions = computed(() =>
  (data.value?.data ?? []).map((session: AccountSessionItem) => {
    const device = describeDevice(session.user_agent);
    const name = [device.browser, device.os].filter(Boolean).join(" · ");

    return {
      ...session,
      device,
      name: name || t("settings.sessions.unknownDevice"),
      lastSeen: formatRelativeTime(session.last_seen_at, locale.value),
      signedIn: formatDate(session.created_at, locale.value),
    };
  }),
);

const otherCount = computed<number>(() => sessions.value.filter(session => !session.current).length);

async function revoke(session: { id: string; name: string }) {
  const confirmed = await confirm({
    type: "warning",
    icon: "i-lucide-log-out",
    title: t("confirm.session.title", { name: session.name }),
    description: t("confirm.session.description"),
    confirmLabel: t("common.signOut"),
  });
  if (!confirmed) return;

  await optimistic(
    data,
    shown => ({
      ...shown,
      data: shown.data.filter(item => item.id !== session.id),
    }),
    () => $fetch(`/api/account/sessions/${encodeURIComponent(session.id)}`, { method: "DELETE" }),
    refresh,
  );
}

async function revokeOthers() {
  const confirmed = await confirm({
    type: "warning",
    icon: "i-lucide-log-out",
    title: t("confirm.otherSessions.title"),
    description: t("confirm.otherSessions.description"),
    confirmLabel: t("settings.sessions.revokeOthers"),
  });
  if (!confirmed) return;

  await optimistic(
    data,
    shown => ({
      ...shown,
      data: shown.data.filter(item => item.current),
    }),
    () => $fetch<{ revoked: number }>("/api/account/sessions", { method: "DELETE" }),
    refresh,
  );
}

defineExpose({
  refresh: async () => {
    await refresh();
  },
});
</script>

<template>
  <section class="space-y-4">
    <UPageCard
      :title="t('settings.sessions.title')"
      :description="t('settings.sessions.description')"
      variant="naked"
      orientation="horizontal"
    >
      <UButton
        :label="t('settings.sessions.revokeOthers')"
        :disabled="otherCount === 0"
        color="neutral"
        variant="outline"
        icon="i-lucide-log-out"
        class="w-fit lg:ms-auto"
        @click="revokeOthers"
      />
    </UPageCard>

    <div v-auto-animate>
      <div
        v-if="loading"
        key="loading"
        class="divide-y divide-default surface"
      >
        <div
          v-for="row in 2"
          :key="row"
          class="flex items-center gap-4 p-5"
        >
          <USkeleton class="size-5" />

          <div class="flex-1 space-y-2">
            <USkeleton class="h-4 w-40 max-w-full" />

            <USkeleton class="h-3 w-64 max-w-full" />
          </div>
        </div>
      </div>

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('settings.sessions.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <ul
        v-else
        key="list"
        v-auto-animate
        class="divide-y divide-default surface"
      >
        <li
          v-for="session in sessions"
          :key="session.id"
          class="flex flex-wrap items-center gap-4 p-5"
        >
          <UIcon
            :name="session.device.icon"
            class="size-5 shrink-0"
            :class="session.current ? 'text-primary' : 'text-muted'"
          />

          <div class="min-w-0 flex-1 space-y-0.5">
            <p class="flex flex-wrap items-center gap-2 font-medium text-highlighted">
              {{ session.name }}

              <UBadge
                v-if="session.current"
                :label="t('settings.sessions.current')"
                color="primary"
                variant="subtle"
                size="sm"
              />
            </p>

            <p class="text-sm text-muted">
              {{ [session.ip, t("settings.sessions.lastActive", { time: session.lastSeen }), t("settings.sessions.signedIn", { date: session.signedIn })].filter(Boolean).join(" · ") }}
            </p>
          </div>

          <UButton
            v-if="!session.current"
            :label="t('settings.sessions.revoke')"
            color="neutral"
            variant="ghost"
            size="sm"
            @click="revoke(session)"
          />
        </li>
      </ul>
    </div>
  </section>
</template>
