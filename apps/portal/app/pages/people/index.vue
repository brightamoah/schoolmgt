<script lang="ts" setup>
import type { Member, MemberGroup, MemberListResponse, MembershipStatus } from "@athena/contracts";
import type { BadgeProps, DropdownMenuItem, TableColumn, TabsItem } from "@nuxt/ui";
import { isStaffRole } from "@athena/contracts";

const { t, locale } = useI18n();
const optimistic = useOptimistic();
const { user } = useUserSession();
const { can } = usePermissions();
const confirm = useConfirm();
const { run } = useApiAction();

const { institutions } = useCurrentInstitution();
const severalSchools = computed<boolean>(() => institutions.value.length > 1);

/** The schools of a member, by name; only those the reader has too. */
function schoolsOf(member: Member): string {
  if (member.role === "tenant_admin") return t("schoolMenu.all");
  return institutions.value.filter(item => member.institution_ids.includes(item.id)).map(item => item.name).join(", ") || "—";
}

const canManage = computed<boolean>(() => can("people.manage"));

/** The dashboard links here with a group. */
const asked = String(useRoute().query.group ?? "");
const group = ref<MemberGroup>(["staff", "guardians", "learners"].includes(asked)
  ? asked as MemberGroup
  : "all");
const inviteOpen = ref<boolean>(false);
const roleOpen = ref<boolean>(false);
const editing = ref<Member | null>(null);

const {
  data,
  rows: members,
  total,
  error,
  refresh,
  loading,
  updating,
  search,
  page,
  sorting,
  header,
} = usePagedList<MemberListResponse>("/api/people/members", {
  name: "people-members",
  filters: () => ({ group: group.value }),
  searchIn: member => [member.name, member.email],
  id: member => member.user_id,
});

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
    header: header(t("people.members.columns.name")),
    meta: {
      class: { th: "w-[32%]", td: "" },
    },
  },
  {
    accessorKey: "role",
    header: header(t("people.members.columns.role")),
  },
  ...(severalSchools.value
    ? [
        {
          id: "schools",
          accessorFn: schoolsOf,
          header: header(t("people.members.columns.schools")),
        } satisfies TableColumn<Member>,
      ]
    : []),
  {
    accessorKey: "status",
    header: header(t("people.members.columns.status")),
    meta: {
      class: { th: "w-28", td: "" },
    },
  },
  {
    accessorKey: "last_login_at",
    header: header(t("people.members.columns.lastLogin")),
    meta: {
      class: { th: "w-36", td: "" },
    },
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

const birthDateOpen = ref<boolean>(false);
function openBirthDate(member: Member) {
  editing.value = member;
  birthDateOpen.value = true;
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
      ...(isStaffRole(member.role)
        ? [
            {
              label: t("birthdays.dateOfBirth"),
              icon: "i-lucide-cake",
              onSelect: () => openBirthDate(member),
            },
          ]
        : []),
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
        v-model:sorting="sorting"
        :data="members"
        :columns="columns"
        :loading="updating"
        :total="total"
        loaded
        :page-size="LIST_PAGE"
        :on-select="onSelect"
      >
        <template #empty>
          <AppEmpty
            icon="i-lucide-users"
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
              <p class="flex items-center gap-2 font-medium text-highlighted">
                <span class="min-w-0 wrap-break-word">{{ row.original.name }}</span>

                <UBadge
                  v-if="isSelf(row.original)"
                  :label="t('people.members.you')"
                  color="primary"
                  variant="subtle"
                  size="sm"
                  class="shrink-0"
                />
              </p>

              <p
                class="text-muted text-xs truncate"
                :title="row.original.email"
              >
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

    <PeopleBirthDateForm
      v-if="canManage && editing"
      v-model:open="birthDateOpen"
      :member="editing"
      @saved="replace"
    />
  </div>
</template>
