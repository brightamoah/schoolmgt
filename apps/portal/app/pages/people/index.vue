<script lang="ts" setup>
import type { Member, MemberGroup, MemberListResponse, MembershipStatus } from "@athena/contracts";
import type { BadgeProps, DropdownMenuItem, TableColumn, TabsItem } from "@nuxt/ui";

const { t, locale } = useI18n();
const optimistic = useOptimistic();
const { user } = useUserSession();
const { can } = usePermissions();
const confirm = useConfirm();
const { run } = useApiAction();

const canManage = computed<boolean>(() => can("people.manage"));
const PAGE_SIZE = 25;

const group = ref<MemberGroup>("all");
const search = ref<string>("");
const debouncedSearch = ref<string>("");
let searchTimer: ReturnType<typeof setTimeout> | undefined;

// Wait for a pause in typing before asking the server.
watch(search, (value) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    debouncedSearch.value = value;
  }, 300);
});
onBeforeUnmount(() => clearTimeout(searchTimer));
const page = ref<number>(1);
const inviteOpen = ref<boolean>(false);
const roleOpen = ref<boolean>(false);
const editing = ref<Member | null>(null);

watch([group, debouncedSearch], () => {
  page.value = 1;
});

const { data, status, error, refresh } = useFetch<MemberListResponse>("/api/people/members", {
  method: "GET",
  key: () => `people-members-${group.value}-${debouncedSearch.value.trim()}-${page.value}`,
  query: {
    group,
    search: computed(() => debouncedSearch.value.trim() || undefined),
    page,
    page_size: PAGE_SIZE,
  },
  lazy: true,
  getCachedData: getCachedFetchData,
});

const members = computed<Member[]>(() => data.value?.data ?? []);
const total = computed<number>(() => data.value?.meta.total ?? 0);
const loading = computed<boolean>(() => status.value === "pending" && !data.value);

const STATUS_COLOR: Record<MembershipStatus, BadgeProps["color"]> = {
  invited: "warning",
  active: "success",
  disabled: "neutral",
};

const groupItems = computed<TabsItem[]>(() =>
  ([
    "all",
    "staff",
    "guardians",
    "learners",
  ] as const).map(value => ({
    label: t(`people.members.groups.${value}`),
    value,
  })),
);

const columns = computed<TableColumn<Member>[]>(() => [
  {
    accessorKey: "name",
    header: t("people.members.columns.name"),
  },
  {
    accessorKey: "role",
    header: t("people.members.columns.role"),
  },
  {
    accessorKey: "status",
    header: t("people.members.columns.status"),
  },
  {
    accessorKey: "last_login_at",
    header: t("people.members.columns.lastLogin"),
  },
  createActionsColumn(t("common.more"), row => canManage.value
    ? actions(row)
    : []),
]);

function isSelf(member: Member): boolean {
  return member.user_id === user.value?.id;
}

function openRole(member: Member) {
  editing.value = member;
  roleOpen.value = true;
}

const onSelect = computed(() => canManage.value
  ? (_event: Event, row: { original: Member }) => {
      if (actions(row.original).length > 0) openRole(row.original);
    }
  : undefined);

async function setStatus(member: Member, next: "active" | "disabled") {
  const confirmed = await confirm(next === "disabled"
    ? {
        type: "warning",
        title: t("people.members.disableConfirm.title", { name: member.name }),
        description: t("people.members.disableConfirm.description"),
        confirmLabel: t("people.members.disable"),
      }
    : {
        title: t("confirm.enableMember.title", { name: member.name }),
        description: t("confirm.enableMember.description"),
        confirmLabel: t("confirm.enableMember.action"),
      });
  if (!confirmed) return;

  const result = await optimistic(
    data,
    shown => ({
      ...shown,
      data: shown.data.map(item => (item.user_id === member.user_id
        ? { ...item, status: next }
        : item)),
    }),
    () => $fetch<{ data: Member }>(`/api/people/members/${member.user_id}`, {
      method: "PUT",
      body: { status: next },
    }),
    refresh,
  );
  if (result) replace(result.data);
}

async function resetTwoFactor(member: Member) {
  const confirmed = await confirm({
    type: "warning",
    title: t("people.members.resetTwoFactorConfirm.title", { name: member.name }),
    description: t("people.members.resetTwoFactorConfirm.description"),
    confirmLabel: t("people.members.resetTwoFactor"),
  });
  if (!confirmed) return;
  await run(() => $fetch(`/api/people/members/${member.user_id}/two-factor`, { method: "DELETE" }));
}

function replace(member: Member) {
  if (!data.value) return;
  data.value = {
    ...data.value,
    data: data.value.data.map(item => (item.user_id === member.user_id
      ? member
      : item)),
  };
}

function actions(member: Member): DropdownMenuItem[][] {
  if (isSelf(member) || member.status === "invited") return [];
  return [
    [
      {
        label: t("people.members.changeRole"),
        icon: "i-lucide-user-round-cog",
        onSelect: () => openRole(member),
      },
      {
        label: t("people.members.resetTwoFactor"),
        icon: "i-lucide-shield-off",
        onSelect: () => resetTwoFactor(member),
      },
    ],
    [
      member.status === "active"
        ? {
            label: t("people.members.disable"),
            icon: "i-lucide-ban",
            color: "error",
            onSelect: () => setStatus(member, "disabled"),
          }
        : {
            label: t("people.members.enable"),
            icon: "i-lucide-rotate-ccw",
            onSelect: () => setStatus(member, "active"),
          },
    ],
  ];
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap justify-between items-center gap-3">
      <UTabs
        v-model="group"
        :items="groupItems"
        :content="false"
        size="sm"
        class="w-full sm:w-auto"
        :ui="{ list: 'overflow-x-auto', trigger: 'shrink-0' }"
      />

      <div class="flex flex-wrap gap-2 w-full sm:w-auto">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          :placeholder="t('people.members.search')"
          :aria-label="t('people.members.search')"
          class="min-w-44 flex-1 sm:w-64"
        />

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
        :rows="5"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('people.members.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppDataTable
        v-else
        key="table"
        v-model:page="page"
        :data="members"
        :columns="columns"
        :loading="status === 'pending'"
        :total="total"
        :page-size="PAGE_SIZE"
        :on-select="onSelect"
      >
        <template #empty>
          <UEmpty
            variant="naked"
            :title="t('people.members.empty.title')"
            :description="t('people.members.empty.description')"
          />
        </template>

        <template #name-cell="{ row }">
          <div class="flex items-center gap-3 min-w-0">
            <UAvatar
              size="md"
              :text="generateInitials(row.original.name)"
              :alt="row.original.name"
              :style="{ backgroundColor: generateColor(row.original.user_id) }"
              :ui="{
                fallback: 'text-ink-highlighted',
              }"
            />

            <div class="min-w-0">
              <p class="flex items-center gap-2 font-medium text-highlighted truncate">
                {{ row.original.name }}
                <UBadge
                  v-if="isSelf(row.original)"
                  :label="t('people.members.you')"
                  color="primary"
                  variant="subtle"
                  size="sm"
                />
              </p>

              <p class="text-muted text-xs truncate">
                {{ row.original.email }}
              </p>
            </div>
          </div>
        </template>

        <template #role-cell="{ row }">
          <div class="flex flex-wrap items-center gap-1.5">
            <span v-if="row.original.role !== 'staff' || row.original.custom_roles.length === 0">
              {{ t(`roles.${row.original.role}`) }}
            </span>

            <UBadge
              v-for="item in row.original.custom_roles"
              :key="item.id"
              :label="item.name"
              color="neutral"
              variant="subtle"
              size="sm"
            />
          </div>
        </template>

        <template #status-cell="{ row }">
          <UBadge
            :label="t(`people.members.statuses.${row.original.status}`)"
            :color="STATUS_COLOR[row.original.status]"
            variant="subtle"
            size="sm"
          />
        </template>

        <template #last_login_at-cell="{ row }">
          <span class="text-muted">
            {{ row.original.last_login_at ? formatRelativeTime(row.original.last_login_at, locale) : t("people.members.never") }}
          </span>
        </template>
      </AppDataTable>
    </div>

    <PeopleInviteForm
      v-if="canManage"
      v-model:open="inviteOpen"
    />

    <PeopleRoleForm
      v-if="canManage && editing"
      v-model:open="roleOpen"
      :member="editing"
      @saved="replace"
    />
  </div>
</template>
