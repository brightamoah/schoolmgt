<script lang="ts" setup>
import type { Announcement, AnnouncementPageResponse } from "@athena/contracts";
import type { DropdownMenuItem } from "@nuxt/ui";
import type { RequestQueued } from "~/composables/useOffline";
import { localDate } from "@athena/contracts";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth", "permission"],
  permission: "academics.view",
  pageTitle: "announcements.title",
  pageDescription: "announcements.description",
  pageWidth: "lg",
});

const { t, locale } = useI18n();
const { can } = usePermissions();
const confirm = useConfirm();
const optimistic = useOptimistic();
const { run } = useApiAction();
const { current, loading: loadingSchool, error: schoolError, refresh: refreshSchool } = useCurrentInstitution();

const institutionId = computed<string | undefined>(() => current.value?.id);
const canManage = computed<boolean>(() => can("announcements.manage"));
const today = computed<string>(() => localDate(current.value?.timezone ?? "UTC"));

const { data, status, error, refresh } = useCachedFetch<AnnouncementPageResponse>("/api/announcements", {
  key: () => `announcements-${institutionId.value}`,
  query: { institution_id: institutionId },
  immediate: false,
  watch: false,
});
watch(institutionId, (id) => {
  if (id) void refresh();
}, { immediate: true });

const items = computed<Announcement[]>(() => data.value?.data ?? []);
const loading = computed<boolean>(() => loadingSchool.value || (Boolean(current.value) && !data.value && !error.value) || (status.value === "pending" && !data.value));

const formOpen = ref<boolean>(false);
const chosen = ref<Announcement | null>(null);
const chosenUnsent = ref<RequestQueued | null>(null);
function edit(announcement: Announcement | null, unsent: RequestQueued | null = null) {
  chosen.value = announcement;
  chosenUnsent.value = unsent;
  formOpen.value = true;
}

const { online, requestsOf, discard } = useOffline();
/** Written on this device; the school does not have them yet. */
const unsent = computed<RequestQueued[]>(() =>
  requestsOf(["announcement"]).filter(({ payload }) => payload.institution_id === institutionId.value));
watch(() => unsent.value.length, (now, before) => {
  if (now < before) void refresh();
});
async function discardUnsent(change: RequestQueued) {
  const confirmed = await confirm({
    type: "delete",
    title: t("announcements.deleteTitle"),
    description: t("announcements.deleteDescription", { title: change.payload.name }),
  });
  if (confirmed) await discard(change.id);
}

const emailing = ref<string>("");
async function send(announcement: Announcement) {
  emailing.value = announcement.id;
  await run(() => $fetch(`/api/announcements/${announcement.id}/email`, {
    method: "POST",
    body: { institution_id: announcement.institution_id },
  }));
  emailing.value = "";
  await refresh();
}
/** How far the emails are, or only the day when they are too old to be known. */
function emailState(announcement: Announcement): string {
  const counts = data.value?.emails[announcement.id];
  const date = formatDate(announcement.emailed_at!, locale.value);
  if (!counts) return t("announcements.emailed", { date });
  if (counts.waiting > 0) return t("announcements.emailing", { sent: counts.sent, total: counts.sent + counts.waiting + counts.failed });
  return counts.failed > 0
    ? t("announcements.emailedPartly", { date, sent: counts.sent, failed: counts.failed })
    : t("announcements.emailedTo", { date, sent: counts.sent });
}
async function askToSend(announcement: Announcement) {
  const confirmed = await confirm({
    icon: "i-lucide-mail",
    title: t("announcements.emailConfirm.title"),
    description: t("announcements.emailConfirm.description"),
    details: [
      {
        label: t("announcements.fields.title"),
        value: announcement.title,
      },
      {
        label: t("schedule.activity.for"),
        value: announcement.target_name ?? t("schedule.activity.wholeSchool"),
      },
    ],
    confirmLabel: t("announcements.sendEmail"),
  });
  if (confirmed) await send(announcement);
}

async function saved(announcement: Announcement | null, email: boolean) {
  await refresh();
  if (announcement && email) await send(announcement);
}

async function remove(announcement: Announcement) {
  const confirmed = await confirm({
    type: "delete",
    title: t("announcements.deleteTitle"),
    description: t("announcements.deleteDescription", { title: announcement.title }),
  });
  if (!confirmed) return;
  await optimistic(
    data,
    value => ({
      ...value,
      data: value.data.filter(item => item.id !== announcement.id),
    }),
    () => $fetch(`/api/announcements/${announcement.id}`, { method: "DELETE" }),
    refresh,
  );
}

function actions(announcement: Announcement): DropdownMenuItem[][] {
  return [
    [
      {
        label: t("common.edit"),
        icon: "i-lucide-pencil",
        onSelect: () => edit(announcement),
      },
      ...(announcement.audience !== "staff" && !announcement.emailed_at
        ? [
            {
              label: t("announcements.sendEmail"),
              icon: "i-lucide-mail",
              onSelect: () => void askToSend(announcement),
            },
          ]
        : []),
    ],
    [
      {
        label: t("common.delete"),
        icon: "i-lucide-trash-2",
        color: "error" as const,
        onSelect: () => void remove(announcement),
      },
    ],
  ];
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <UButton
        v-if="canManage && current"
        :label="t('announcements.add')"
        icon="i-lucide-plus"
        class="ms-auto"
        @click="edit(null)"
      />
    </div>

    <section
      v-if="canManage && unsent.length > 0"
      class="space-y-3"
    >
      <h2 class="text-base font-semibold text-highlighted">
        {{ t("learners.offline.unsent") }}
      </h2>

      <ul
        v-auto-animate
        class="divide-y divide-default surface"
      >
        <li
          v-for="change in unsent"
          :key="change.id"
          class="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5"
        >
          <div class="min-w-0 flex-1 basis-48">
            <p class="break-words font-medium text-highlighted">
              {{ change.payload.name }}
            </p>

            <p
              v-if="change.problem"
              class="text-sm text-muted"
            >
              {{ change.problem.description }}
            </p>
          </div>

          <div class="flex items-center gap-2">
            <UBadge
              :label="t(unsentUi[change.state].label)"
              :color="unsentUi[change.state].color"
              variant="subtle"
              size="sm"
            />

            <UButton
              icon="i-lucide-pencil"
              color="neutral"
              variant="ghost"
              size="sm"
              :aria-label="t('announcements.edit')"
              @click="edit(null, change)"
            />

            <UButton
              icon="i-lucide-trash-2"
              color="error"
              variant="ghost"
              size="sm"
              :aria-label="t('offline.discard.action')"
              @click="discardUnsent(change)"
            />
          </div>
        </li>
      </ul>
    </section>

    <div v-auto-animate>
      <AppLoadError
        v-if="schoolError || error"
        key="error"
        :title="t('announcements.loadError')"
        :error="schoolError ?? error"
        @retry="schoolError ? refreshSchool() : refresh()"
      />

      <SettingsSkeleton
        v-else-if="loading"
        key="loading"
        :rows="4"
      />

      <AppEmpty
        v-else-if="items.length === 0"
        key="empty"
        icon="i-lucide-megaphone"
        :title="t('announcements.empty.title')"
        :description="canManage ? t('announcements.empty.manager') : t('announcements.empty.description')"
        class="surface py-16"
      />

      <ul
        v-else
        key="list"
        class="divide-y divide-default surface"
      >
        <li
          v-for="item in items"
          :key="item.id"
          class="p-4 sm:p-5"
        >
          <AnnouncementsCard :announcement="item">
            <template
              v-if="canManage && online"
              #actions
            >
              <UDropdownMenu
                :items="actions(item)"
                :content="{ align: 'end' }"
              >
                <UButton
                  icon="i-lucide-ellipsis-vertical"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  :loading="emailing === item.id"
                  :aria-label="t('announcements.actionsFor', { title: item.title })"
                />
              </UDropdownMenu>
            </template>

            <template #facts>
              <UBadge
                :label="t(`announcements.audiences.${item.audience}`)"
                color="neutral"
                variant="subtle"
                size="sm"
              />

              <UBadge
                v-if="item.expires_on && item.expires_on < today"
                :label="t('announcements.ended')"
                color="warning"
                variant="subtle"
                size="sm"
              />

              <span v-else-if="item.expires_on">{{ t("announcements.until", { date: formatDay(item.expires_on, locale) }) }}</span>

              <span v-if="canManage && item.emailed_at">{{ emailState(item) }}</span>
            </template>
          </AnnouncementsCard>
        </li>
      </ul>
    </div>

    <AnnouncementsForm
      v-if="canManage && current"
      v-model:open="formOpen"
      :institution-id="current.id"
      :today="today"
      :announcement="chosen"
      :unsent="chosenUnsent"
      @saved="saved"
    />
  </div>
</template>
