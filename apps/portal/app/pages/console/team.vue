<script lang="ts" setup>
import type { TeamMember, TeamResponse } from "@athena/contracts";
import type { TableColumn } from "@nuxt/ui";

definePageMeta({
  layout: "console",
  middleware: "console",
  consoleOwner: true,
  pageTitle: "console.team.title",
  pageDescription: "console.team.hint",
});

const { t, locale } = useI18n();
const { operator } = useOperator();
const { run } = useApiAction();

const { data, status, error, refresh } = useFetch<TeamResponse>("/api/platform/team", {
  method: "GET",
  key: "console-team",
  lazy: true,
});
const team = computed<TeamMember[]>(() => data.value?.data ?? []);

const modalOpen = ref<boolean>(false);
const mode = ref<"add" | "edit" | "remove">("add");
const selected = ref<TeamMember | null>(null);
function start(next: typeof mode.value, member: TeamMember | null = null) {
  mode.value = next;
  selected.value = member;
  modalOpen.value = true;
}
async function invite(member: TeamMember) {
  await run(() => $fetch(`/api/platform/team/${member.id}/invite`, { method: "POST" }));
}

const columns = computed<TableColumn<TeamMember>[]>(() => [
  {
    accessorKey: "name",
    header: t("common.name"),
  },
  {
    accessorKey: "email",
    header: t("common.email"),
  },
  {
    accessorKey: "role",
    header: t("console.team.role"),
    cell: ({ row }) => t(`console.roles.${row.original.role}`),
  },
  {
    accessorKey: "last_login_at",
    header: t("console.team.lastSignIn"),
    cell: ({ row }) => {
      if (row.original.last_login_at) return formatDateTime(row.original.last_login_at, locale.value);
      return t(row.original.ready
        ? "console.team.never"
        : "console.team.invited");
    },
  },
  createActionsColumn<TeamMember>(t("common.actions"), member => member.id === operator.value?.id
    ? []
    : [
        [
          {
            label: t("console.team.edit.action"),
            icon: "i-lucide-user-cog",
            onSelect: () => start("edit", member),
          },
          ...(member.ready
            ? []
            : [
                {
                  label: t("console.team.resend"),
                  icon: "i-lucide-send",
                  onSelect: () => {
                    void invite(member);
                  },
                },
              ]),
        ],
        [
          {
            label: t("console.team.remove.action"),
            icon: "i-lucide-user-minus",
            color: "error" as const,
            onSelect: () => start("remove", member),
          },
        ],
      ]),
]);
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="max-w-2xl text-sm text-pretty text-muted">
        {{ t("console.team.hint") }}
      </p>

      <UButton
        :label="t('console.team.add.action')"
        icon="i-lucide-user-plus"
        @click="start('add')"
      />
    </div>

    <AppLoadError
      v-if="error"
      :title="t('console.team.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <SettingsSkeleton
      v-else-if="status === 'pending' && !data"
      :rows="3"
    />

    <AppDataTable
      v-else
      :data="team"
      :columns="columns"
    />

    <ConsoleTeamModal
      v-model:open="modalOpen"
      :mode="mode"
      :member="selected"
      @saved="refresh()"
    />
  </div>
</template>
