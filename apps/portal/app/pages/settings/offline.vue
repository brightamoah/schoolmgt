<script lang="ts" setup>
import { SIGN_OUT_LATER } from "~/lib/device/person";

definePageMeta({
  middleware: ["auth", "permission"],
  permission: [
    "attendance.take",
    "attendance.manage",
    "assessment.enter",
    "assessment.manage",
    "learners.view",
    "finance.collect",
  ],
});

const { t } = useI18n();
const localePath = useLocalePath();
const confirm = useConfirm();
const { show } = useServerToast();
const { session } = useUserSession();
const { can } = usePermissions();
const {
  online,
  changes,
  needsSignIn,
  needsPin,
  lockedChanges,
  hasPin,
  available,
  openedOffline,
  changePin,
  forgetDevice,
} = useOffline();

const pinOpen = ref<boolean>(false);

const status = computed<{ icon: string; text: string; title: string; description: string }>(() => {
  if (!available.value) {
    return {
      icon: "i-lucide-circle-slash",
      text: "text-muted",
      title: t("offline.status.unavailable.title"),
      description: t("offline.status.unavailable.description"),
    };
  }
  if (needsPin.value) {
    return {
      icon: "i-lucide-lock",
      text: "text-warning",
      title: t("offline.status.locked.title"),
      description: lockedChanges.value > 0
        ? t("offline.status.locked.waiting", { count: lockedChanges.value }, lockedChanges.value)
        : t("offline.status.locked.description"),
    };
  }
  if (!online.value) {
    return {
      icon: "i-lucide-cloud-off",
      text: "text-warning",
      title: t("offline.status.offline.title"),
      description: t("offline.status.offline.description"),
    };
  }
  if (changes.value.length > 0) {
    return {
      icon: "i-lucide-refresh-cw",
      text: "text-info",
      title: t("offline.status.waiting.title"),
      description: t("offline.status.waiting.description"),
    };
  }
  return {
    icon: "i-lucide-cloud-check",
    text: "text-success",
    title: t("offline.status.upToDate.title"),
    description: t("offline.status.upToDate.description"),
  };
});

/**
 * This page was opened with a PIN, so sign-in would otherwise send people back here. The browser may still hold
 * a colleague's session: that one ends first, or this person would go on under the colleague's name.
 */
async function signIn() {
  localStorage.setItem(SIGN_OUT_LATER, "other");
  await $fetch("/api/auth/logout", { method: "POST" })
    .then(() => localStorage.removeItem(SIGN_OUT_LATER))
    .catch(() => undefined);
  session.value = null;
  await navigateTo(localePath("/auth/login"), { external: true });
}

async function openWithPin() {
  await navigateTo({
    path: localePath("/auth/offline"),
    query: {
      to: localePath("/settings/offline"),
    },
  });
}

async function turnOffPin() {
  const confirmed = await confirm({
    type: "delete",
    title: t("offline.pin.removeTitle"),
    description: t("offline.pin.removeDescription"),
    confirmLabel: t("offline.pin.remove"),
  });
  if (!confirmed || !await changePin(null)) return;
  show({
    kind: "deleted",
    title: t("offline.pin.removedTitle"),
    description: t("offline.pin.removedDescription"),
  });
}

async function clearDevice() {
  const count = changes.value.length + lockedChanges.value;
  const hadPage = openedOffline.value;
  const confirmed = await confirm({
    type: "delete",
    title: t("offline.clear.title"),
    description: count > 0
      ? t("offline.clear.unsent", { count }, count)
      : t("offline.clear.description"),
    confirmLabel: t("offline.clear.action"),
  });
  if (!confirmed) return;
  await forgetDevice();
  show({
    kind: "deleted",
    title: t("offline.clear.doneTitle"),
    description: t("offline.clear.doneDescription"),
  });
  // Opened with a PIN that is gone now, so nobody is known here any more.
  if (hadPage) {
    session.value = null;
    await navigateTo(localePath("/auth/offline"));
  }
}
</script>

<template>
  <div>
    <ClientOnly>
      <template #fallback>
        <SettingsSkeleton :rows="3" />
      </template>

      <div class="space-y-12">
        <section class="space-y-4">
          <UPageCard
            variant="naked"
            :title="t('offline.title')"
            :description="t('offline.description')"
          />

          <div class="surface flex flex-wrap items-center justify-between gap-4 rounded-xl p-5">
            <div class="flex gap-3">
              <UIcon
                :name="status.icon"
                class="mt-0.5 size-5 shrink-0"
                :class="[status.text]"
              />

              <div class="space-y-0.5">
                <p class="font-medium text-highlighted">
                  {{ status.title }}
                </p>

                <p class="text-sm text-muted">
                  {{ status.description }}
                </p>
              </div>
            </div>

            <UButton
              v-if="needsPin"
              :label="t('offline.status.openWithPin')"
              icon="i-lucide-lock-open"
              @click="openWithPin"
            />

            <UButton
              v-else-if="needsSignIn"
              :label="t('offline.status.signIn')"
              icon="i-lucide-log-in"
              @click="signIn"
            />
          </div>

          <OfflineChangeList v-if="changes.length > 0" />
        </section>

        <section
          v-if="available && !needsPin"
          class="space-y-4"
        >
          <UPageCard
            variant="naked"
            :title="t('offline.pin.section')"
            :description="t('offline.pin.sectionDescription')"
          />

          <UPageCard variant="subtle">
            <div class="flex flex-wrap items-center justify-between gap-4">
              <p class="text-sm text-default">
                {{ t(hasPin ? "offline.pin.on" : "offline.pin.off") }}
              </p>

              <div class="flex gap-2">
                <UButton
                  v-if="hasPin"
                  :label="t('offline.pin.remove')"
                  color="error"
                  variant="ghost"
                  @click="turnOffPin"
                />

                <UButton
                  :label="t(hasPin ? 'offline.pin.change' : 'offline.pin.set')"
                  :variant="hasPin ? 'outline' : 'solid'"
                  :color="hasPin ? 'neutral' : 'primary'"
                  icon="i-lucide-key-round"
                  @click="pinOpen = true"
                />
              </div>
            </div>
          </UPageCard>
        </section>

        <OfflineReceiptNumbers v-if="available && !needsPin && can('finance.collect')" />

        <section
          v-if="available"
          class="space-y-4"
        >
          <UPageCard
            variant="naked"
            :title="t('offline.clear.section')"
            :description="t('offline.clear.sectionDescription')"
          />

          <UButton
            :label="t('offline.clear.action')"
            icon="i-lucide-trash-2"
            color="error"
            variant="outline"
            @click="clearDevice"
          />
        </section>

        <OfflinePinModal v-model:open="pinOpen" />
      </div>
    </ClientOnly>
  </div>
</template>
