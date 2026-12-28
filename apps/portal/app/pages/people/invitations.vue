<script lang="ts" setup>
import type { Invitation, InvitationListResponse, InvitationStatus } from "@athena/contracts";
import type { BadgeProps, DropdownMenuItem } from "@nuxt/ui";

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

const { data, status, error, refresh } = useFetch<InvitationListResponse>("/api/people/invitations", {
  method: "GET",
  key: () => `people-invitations-${showClosed.value}`,
  query: {
    include_closed: computed(() => String(showClosed.value)),
  },
  lazy: true,
  getCachedData: getCachedFetchData,
});

const invitations = computed<Invitation[]>(() => data.value?.data ?? []);
const loading = computed<boolean>(() => status.value === "pending" && !data.value);

const STATUS_COLOR: Record<InvitationStatus, BadgeProps["color"]> = {
  pending: "info",
  expired: "warning",
  accepted: "success",
  revoked: "neutral",
};

async function resend(invitation: Invitation) {
  const result = await run(() => $fetch<{ data: Invitation }>(`/api/people/invitations/${invitation.id}/resend`, { method: "POST" }));
  if (result) void refresh();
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
