<script lang="ts" setup>
import type { Invitation, InvitationListWithMailResponse, InvitationStatus, MailProgress, ResendInvitationsResponse } from "@athena/contracts";
import type { BadgeProps, DropdownMenuItem } from "@nuxt/ui";
import { useTimeoutFn } from "@vueuse/core";

const { t, locale } = useI18n();
const optimistic = useOptimistic();
const { can } = usePermissions();
const confirm = useConfirm();
const { run } = useApiAction();

const canManage = computed<boolean>(() => can("people.manage"));
const showClosed = ref<boolean>(false);
const inviteOpen = ref<boolean>(false);
const editOpen = ref<boolean>(false);
const editing = ref<Invitation | null>(null);
function edit(invitation: Invitation) {
  editing.value = invitation;
  editOpen.value = true;
}

const { data, status, error, refresh } = useCachedFetch<InvitationListWithMailResponse>("/api/people/invitations", {
  key: () => `people-invitations-${showClosed.value}`,
  query: {
    include_closed: computed(() => String(showClosed.value)),
  },
  // Emails are sent in the background, while nobody saves anything here.
  live: true,
});

const invitations = computed<Invitation[]>(() => data.value?.data ?? []);
const loading = computed<boolean>(() => status.value === "pending" && !data.value);

function mailOf(invitation: Invitation): MailProgress | undefined {
  return data.value?.mail?.[invitation.id];
}

/** Sent again just now, with the time of the email before: the list may still know only that one. */
const resent = ref<Record<string, string | null>>({});
function awaitsNewMail(invitation: Invitation): boolean {
  const before = resent.value[invitation.id];
  return before !== undefined && (mailOf(invitation)?.created_at ?? null) === before;
}

type MailNote = { text: string; reason: string | null; look: string };
/** What there is to say about the email of an open invitation. Nothing once it was sent. */
function mailNote(invitation: Invitation): MailNote | null {
  if (awaitsNewMail(invitation)) {
    return {
      text: t("people.invitations.mail.waiting"),
      reason: null,
      look: "text-muted",
    };
  }
  const mail = mailOf(invitation);
  if (!mail || mail.status === "sent" || (invitation.status !== "pending" && invitation.status !== "expired")) return null;
  if (mail.status === "failed") {
    return {
      text: t("people.invitations.mail.failed"),
      reason: mail.last_error,
      look: "text-error",
    };
  }
  return mail.last_error
    ? {
        text: t("people.invitations.mail.retrying"),
        reason: mail.last_error,
        look: "text-warning",
      }
    : {
        text: t("people.invitations.mail.waiting"),
        reason: null,
        look: "text-muted",
      };
}

// A new email is sent within seconds, so the list looks again a few times while one is on its way.
const LOOK_AGAIN_MS = 4000;
const MAX_LOOKS = 5;
const looks = ref<number>(0);
const underway = computed<boolean>(() => invitations.value.some((invitation) => {
  if (awaitsNewMail(invitation)) return true;
  const mail = mailOf(invitation);
  return mail?.last_error === null && (mail.status === "queued" || mail.status === "sending");
}));
const { start: lookAgain } = useTimeoutFn(async () => {
  looks.value += 1;
  await refresh();
}, LOOK_AGAIN_MS, { immediate: false });
watch(data, () => {
  if (import.meta.server) return;
  if (!underway.value) looks.value = 0;
  else if (looks.value < MAX_LOOKS) lookAgain();
  else resent.value = {};
}, { immediate: true });

const STATUS_COLOR: Record<InvitationStatus, BadgeProps["color"]> = {
  pending: "info",
  expired: "warning",
  accepted: "success",
  revoked: "neutral",
};

/** Longer than any email needs, so one that still waits is stuck. */
const STUCK_AFTER_MS = 2 * 60 * 1000;
/** Open invitations whose email did not go out, except those being sent right now. */
const unsent = computed<Invitation[]>(() => invitations.value.filter((invitation) => {
  const mail = mailOf(invitation);
  if (!mail || mail.status === "sent" || awaitsNewMail(invitation)) return false;
  if (invitation.status !== "pending" && invitation.status !== "expired") return false;
  return mail.last_error !== null || Date.now() - Date.parse(mail.created_at) > STUCK_AFTER_MS;
}));
const refused = ref<ResendInvitationsResponse["data"]["refused"]>([]);

/** Says at once that the emails are on their way, and looks until the list knows it too. */
function watchNewMail(ids: string[]) {
  resent.value = {
    ...resent.value,
    ...Object.fromEntries(ids.map(id => [id, data.value?.mail?.[id]?.created_at ?? null])),
  };
  looks.value = 0;
  void refresh();
}

async function resend(invitation: Invitation) {
  await confirm({
    icon: "i-lucide-send",
    title: t("people.invitations.resendConfirm.title", { name: invitation.name }),
    description: t("people.invitations.resendConfirm.description", { email: invitation.email }),
    confirmLabel: t("people.invitations.resend"),
    action: async () => {
      const result = await run(() => $fetch<{ data: Invitation }>(`/api/people/invitations/${invitation.id}/resend`, { method: "POST" }));
      if (result) watchNewMail([invitation.id]);
      return result;
    },
  });
}

async function resendUnsent() {
  const ids = unsent.value.map(item => item.id);
  await confirm({
    icon: "i-lucide-send",
    title: t("people.invitations.resendAllConfirm.title", { count: ids.length }, ids.length),
    description: t("people.invitations.resendAllConfirm.description"),
    confirmLabel: t("people.invitations.resend"),
    action: async () => {
      const result = await run(() => $fetch<ResendInvitationsResponse>("/api/people/invitations/resend", {
        method: "POST",
        body: { ids },
      }));
      if (result) {
        refused.value = result.data.refused;
        watchNewMail(result.data.resent.map(item => item.id));
      }
      return result;
    },
  });
}

async function revoke(invitation: Invitation) {
  const confirmed = await confirm({
    type: "warning",
    title: t("people.invitations.revokeConfirm.title", { email: invitation.email }),
    description: t("people.invitations.revokeConfirm.description"),
    confirmLabel: t("people.invitations.revoke"),
  });
  if (!confirmed) return;

  await optimistic(
    data,
    shown => ({
      ...shown,
      data: shown.data.map(item => (item.id === invitation.id
        ? { ...item, status: "revoked" as const }
        : item)),
    }),
    () => $fetch(`/api/people/invitations/${invitation.id}/revoke`, { method: "POST" }),
    refresh,
  );
}

function actions(invitation: Invitation): DropdownMenuItem[][] {
  if (invitation.status !== "pending" && invitation.status !== "expired") return [];
  return [
    [
      {
        label: t("common.edit"),
        icon: "i-lucide-pencil",
        onSelect: () => edit(invitation),
      },
      {
        label: t("people.invitations.resend"),
        icon: "i-lucide-send",
        onSelect: () => resend(invitation),
      },
    ],
    [
      {
        label: t("people.invitations.revoke"),
        icon: "i-lucide-x",
        color: "error",
        onSelect: () => revoke(invitation),
      },
    ],
  ];
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <USwitch
        v-model="showClosed"
        :label="t('people.invitations.showClosed')"
        size="sm"
      />

      <div class="flex flex-wrap gap-2">
        <UButton
          v-if="canManage && unsent.length > 0"
          :label="t('people.invitations.resendAll', { count: unsent.length })"
          icon="i-lucide-send"
          color="neutral"
          variant="outline"
          @click="resendUnsent"
        />

        <SetupImportButton list="staff" />

        <UButton
          v-if="canManage"
          :label="t('people.invitations.invite')"
          icon="i-lucide-user-plus"
          @click="inviteOpen = true"
        />
      </div>
    </div>

    <div v-auto-animate>
      <InviteRefusals
        v-if="refused.length > 0"
        key="refused"
        :refused="refused"
        :title="t('people.invitations.notResent', { count: refused.length }, refused.length)"
        close
        class="mb-4"
        @update:open="refused = []"
      />

      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="3"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('people.invitations.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="invitations.length === 0"
        key="empty"
        icon="i-lucide-mail"
        :title="t('people.invitations.empty.title')"
        :description="t('people.invitations.empty.description')"
        :actions="canManage ? [{ label: t('people.invitations.invite'), icon: 'i-lucide-user-plus', onClick: () => (inviteOpen = true) }] : []"
        class="surface py-14"
      />

      <ul
        v-else
        key="list"
        v-auto-animate
        class="surface divide-y divide-default overflow-hidden"
      >
        <li
          v-for="invitation in invitations"
          :key="invitation.id"
          class="flex flex-wrap items-center gap-3 px-4 py-3.5 sm:flex-nowrap sm:gap-4 sm:px-5"
        >
          <div class="min-w-0 flex-1 space-y-0.5">
            <p class="flex flex-wrap items-center gap-2 text-sm font-medium text-highlighted">
              <span class="truncate">{{ invitation.name }}</span>

              <span class="truncate font-normal text-muted">{{ invitation.email }}</span>
            </p>

            <p class="text-xs text-muted">
              {{ t(`roles.${invitation.role}`) }}
              <template v-if="invitation.invited_by">
                <span class="mx-1 text-dimmed">·</span>{{ t("people.invitations.invitedBy", { name: invitation.invited_by }) }}
              </template>

              <span class="mx-1 text-dimmed">·</span>

              <template v-if="invitation.status === 'pending'">
                {{ t("people.invitations.expires", { date: formatRelativeTime(invitation.expires_at, locale) }) }}
              </template>

              <template v-else>
                {{ t("people.invitations.sentAt", { date: formatDate(invitation.last_sent_at, locale) }) }}
              </template>
            </p>

            <p
              v-if="mailNote(invitation)"
              class="text-xs text-muted"
            >
              <span
                class="font-medium"
                :class="mailNote(invitation)?.look"
              >{{ mailNote(invitation)?.text }}</span>
              {{ mailNote(invitation)?.reason }}
            </p>
          </div>

          <UBadge
            :label="t(`people.invitations.statuses.${invitation.status}`)"
            :color="STATUS_COLOR[invitation.status]"
            variant="subtle"
            size="sm"
          />

          <UDropdownMenu
            v-if="canManage && actions(invitation).length > 0"
            :items="actions(invitation)"
            :content="{ align: 'end' }"
          >
            <UButton
              icon="i-lucide-ellipsis"
              color="neutral"
              variant="ghost"
              size="sm"
              :aria-label="t('common.more')"
            />
          </UDropdownMenu>

          <span
            v-else
            class="w-8"
          />
        </li>
      </ul>
    </div>

    <PeopleInviteForm
      v-if="canManage"
      v-model:open="inviteOpen"
      @invited="refresh()"
    />

    <PeopleEditInvitationForm
      v-if="canManage && editing"
      :key="editing.id"
      v-model:open="editOpen"
      :invitation="editing"
      @saved="refresh()"
    />
  </div>
</template>
