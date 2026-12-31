<script lang="ts" setup>
import type {
  BuiltInRole,
  CustomRole,
  MembershipRole,
  Permission,
  RoleCatalogueResponse,
} from "@athena/contracts";
import type { DropdownMenuItem } from "@nuxt/ui";
import { coversPermissions, permissionSchema } from "@athena/contracts";

const { t } = useI18n();
const optimistic = useOptimistic();
const { user } = useUserSession();
const { canEverywhere } = usePermissions();
const confirm = useConfirm();
const { run } = useApiAction();

const canManage = computed<boolean>(() => canEverywhere("roles.manage"));

const { data, status, error, refresh } = useCachedFetch<RoleCatalogueResponse>("/api/people/roles", {
  key: "people-roles",
});

const builtIn = computed<BuiltInRole[]>(() => (data.value?.data.built_in ?? []).filter(item => item.role !== "staff"));
const custom = computed<CustomRole[]>(() => data.value?.data.custom ?? []);
const loading = computed<boolean>(() => status.value === "pending" && !data.value);

const formOpen = ref<boolean>(false);
const editing = ref<CustomRole | null>(null);
const editingBuiltIn = ref<MembershipRole | null>(null);
const start = ref<Permission[]>([]);

/** Nobody can change a role that allows more than they can do themselves. */
function withinReach(permissions: Permission[]): boolean {
  return canManage.value && coversPermissions(user.value?.permissions ?? [], permissions);
}

function openForm(options: { role?: CustomRole; builtIn?: BuiltInRole; from?: Permission[] } = {}) {
  editing.value = options.role ?? null;
  editingBuiltIn.value = options.builtIn?.role ?? null;
  start.value = options.builtIn?.permissions ?? options.from ?? [];
  formOpen.value = true;
}

async function restore(role: BuiltInRole) {
  const confirmed = await confirm({
    type: "warning",
    title: t("people.roles.restoreConfirm.title", {
      role: t(`roles.${role.role}`),
    }),
    description: t("people.roles.restoreConfirm.description"),
    confirmLabel: t("people.roles.restore"),
  });
  if (!confirmed) return;
  const result = await run(() => $fetch(`/api/people/roles/built-in/${role.role}`, {
    method: "PUT",
    body: { permissions: null },
  }));
  if (result) void refresh();
}

async function remove(role: CustomRole) {
  const confirmed = await confirm({
    type: "delete",
    title: t("people.roles.deleteConfirm.title", { role: role.name }),
    description: t("people.roles.deleteConfirm.description", { count: role.member_count }, role.member_count),
    confirmLabel: t("people.roles.delete"),
  });
  if (!confirmed) return;
  await optimistic(
    data,
    shown => ({
      ...shown,
      data: {
        ...shown.data,
        custom: shown.data.custom.filter(item => item.id !== role.id),
      },
    }),
    () => $fetch(`/api/people/roles/${role.id}`, { method: "DELETE" }),
    refresh,
  );
}

function copyAction(permissions: Permission[]): DropdownMenuItem {
  return {
    label: t("people.roles.copy"),
    icon: "i-lucide-copy",
    onSelect: () => openForm({ from: permissions }),
  };
}

function customActions(role: CustomRole): DropdownMenuItem[][] {
  return [
    [
      {
        label: t("common.edit"),
        icon: "i-lucide-pencil",
        onSelect: () => openForm({ role }),
      },
      copyAction(role.permissions),
    ],
    [
      {
        label: t("people.roles.delete"),
        icon: "i-lucide-trash-2",
        color: "error",
        onSelect: () => remove(role),
      },
    ],
  ];
}

function builtInActions(role: BuiltInRole): DropdownMenuItem[][] {
  return [
    [
      ...(role.editable
        ? [
            {
              label: t("people.roles.change"),
              icon: "i-lucide-pencil",
              onSelect: () => openForm({ builtIn: role }),
            },
          ]
        : []),
      copyAction(role.permissions),
      ...(role.customised
        ? [
            {
              label: t("people.roles.restore"),
              icon: "i-lucide-rotate-ccw",
              onSelect: () => restore(role),
            },
          ]
        : []),
    ],
  ];
}

function summary(permissions: Permission[]): string {
  if (permissions.length === permissionSchema.options.length) return t("people.roles.everything");
  if (permissions.length === 0) return t("people.roles.nothing");
  return permissions.map(item => t(`permissions.items.${item.replace(".", "_")}`)).join(" · ");
}
</script>

<template>
  <div v-auto-animate>
    <SettingsSkeleton
      v-if="loading"
      :rows="6"
    />

    <AppLoadError
      v-else-if="error"
      :title="t('people.roles.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <div
      v-else
      class="space-y-10"
    >
      <section class="space-y-4">
        <UPageCard
          :title="t('people.roles.customTitle')"
          :description="t('people.roles.customDescription')"
          variant="naked"
          orientation="horizontal"
        >
          <UButton
            v-if="canManage"
            :label="t('people.roles.create')"
            icon="i-lucide-plus"
            class="w-fit lg:ms-auto"
            @click="openForm()"
          />
        </UPageCard>

        <AppEmpty
          v-if="custom.length === 0"
          icon="i-lucide-shield"
          variant="outline"
          :title="t('people.roles.empty.title')"
          :description="t('people.roles.empty.description')"
        />

        <ul
          v-else
          v-auto-animate
          class="surface divide-y divide-default"
        >
          <li
            v-for="role in custom"
            :key="role.id"
            class="flex items-start justify-between gap-4 px-5 py-4"
          >
            <div class="min-w-0 space-y-1">
              <p class="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span class="font-medium text-highlighted">{{ role.name }}</span>

                <span class="text-xs text-muted tabular-nums">
                  {{ t("people.roles.members", { count: role.member_count }, role.member_count) }}
                </span>
              </p>

              <p
                v-if="role.description"
                class="text-sm text-toned"
              >
                {{ role.description }}
              </p>

              <p class="line-clamp-2 text-sm text-muted">
                {{ summary(role.permissions) }}
              </p>
            </div>

            <UDropdownMenu
              v-if="withinReach(role.permissions)"
              :items="customActions(role)"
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
          </li>
        </ul>
      </section>

      <section class="space-y-4">
        <UPageCard
          :title="t('people.roles.builtInTitle')"
          :description="t('people.roles.builtInDescription')"
          variant="naked"
        />

        <ul class="surface divide-y divide-default">
          <li
            v-for="role in builtIn"
            :key="role.role"
            class="flex items-start justify-between gap-4 px-5 py-4"
          >
            <div class="min-w-0 space-y-1">
              <p class="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span class="font-medium text-highlighted">{{ t(`roles.${role.role}`) }}</span>

                <UBadge
                  v-if="role.customised"
                  :label="t('people.roles.customised')"
                  color="primary"
                  variant="subtle"
                  size="sm"
                />

                <span class="text-xs text-muted tabular-nums">
                  {{ t("people.roles.members", { count: role.member_count }, role.member_count) }}
                </span>
              </p>

              <p class="line-clamp-2 text-sm text-muted">
                {{ summary(role.permissions) }}
              </p>
            </div>

            <UDropdownMenu
              v-if="withinReach(role.permissions)"
              :items="builtInActions(role)"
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
          </li>
        </ul>
      </section>
    </div>

    <PeopleCustomRoleForm
      v-if="canManage"
      v-model:open="formOpen"
      :role="editing"
      :built-in="editingBuiltIn"
      :start="start"
      @saved="refresh"
    />
  </div>
</template>
