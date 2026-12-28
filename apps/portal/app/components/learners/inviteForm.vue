<script lang="ts" setup>
import type { Institution, InvitableGuardian, InviteGuardiansResponse, LearnerAudienceInput } from "@athena/contracts";
import type { TableColumn } from "@nuxt/ui";
import { INVITABLE_LIMIT } from "@athena/contracts";

/** Invites the guardians of a class, some levels, the whole school or chosen learners together. */
const { institution, learnerIds = [] } = defineProps<{
  institution: Institution;
  /** Learners chosen in the list; people can still choose others. */
  learnerIds?: string[];
}>();

const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const { run, pending } = useApiAction();

const audience = ref<LearnerAudienceInput>({ scope: "school" });
const guardians = ref<InvitableGuardian[] | null>(null);
const selection = ref<Record<string, boolean>>({});
/** Who was not invited, after sending. */
const refused = ref<InviteGuardiansResponse["data"]["refused"]>([]);

watch(open, (value) => {
  if (!value) return;
  refused.value = [];
  guardians.value = null;
  audience.value = {
    scope: learnerIds.length > 0
      ? "learners"
      : "school",
    ids: [...learnerIds],
    residency: "all",
  };
  if (learnerIds.length > 0) void find();
});

const ready = computed<InvitableGuardian[]>(() => (guardians.value ?? []).filter(item => !item.has_access && item.email));
const noEmail = computed<number>(() => (guardians.value ?? []).filter(item => !item.has_access && !item.email).length);
const withAccess = computed<number>(() => (guardians.value ?? []).filter(item => item.has_access).length);
const chosen = computed<InvitableGuardian[]>(() => ready.value.filter(item => selection.value[item.id]));
const canFind = computed<boolean>(() => audience.value.scope === "school" || (audience.value.ids?.length ?? 0) > 0);

const facts = computed(() => [
  { key: "ready", value: ready.value.length },
  { key: "noEmail", value: noEmail.value },
  { key: "withAccess", value: withAccess.value },
]);
const columns = computed<TableColumn<InvitableGuardian>[]>(() => [
  createSelectColumn<InvitableGuardian>({
    all: t("common.table.selectAll"),
    one: item => t("common.table.selectOne", { name: item.name }),
  }),
  {
    id: "guardian",
    header: t("learners.columns.guardian"),
  },
  {
    id: "learners",
    header: t("nav.learners"),
  },
]);

async function find() {
  const result = await run(() => $fetch<{ data: InvitableGuardian[] }>("/api/learners/invitable", {
    query: {
      institution_id: institution.id,
      scope: audience.value.scope,
      ids: audience.value.ids?.join(",") || undefined,
      residency: audience.value.residency,
    },
  }));
  if (!result) return;
  guardians.value = result.data;
  selection.value = Object.fromEntries(ready.value.map(item => [item.id, true]));
}

async function send() {
  const result = await run(() => $fetch<InviteGuardiansResponse>("/api/learners/access/bulk", {
    method: "POST",
    body: {
      institution_id: institution.id,
      guardian_ids: chosen.value.map(item => item.id),
    },
  }));
  if (!result) return;
  emit("saved");
  refused.value = result.data.refused;
  if (refused.value.length === 0) open.value = false;
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('learners.invite.title')"
    :description="t('learners.invite.description')"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <div
        v-if="refused.length > 0"
        class="space-y-5"
      >
        <InviteRefusals :refused="refused" />

        <div class="flex justify-end">
          <UButton
            :label="t('common.close')"
            color="neutral"
            variant="outline"
            @click="open = false"
          />
        </div>
      </div>

      <UForm
        v-else-if="!guardians"
        :state="audience"
        class="space-y-6"
        @submit="find"
      >
        <LearnersAudiencePicker
          v-model="audience"
          :institution="institution"
        />

        <div class="flex justify-end gap-2 border-t border-default pt-4">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t('learners.invite.find')"
            trailing-icon="i-lucide-arrow-right"
            :loading="pending"
            :disabled="!canFind"
          />
        </div>
      </UForm>

      <div
        v-else
        class="space-y-5"
      >
        <dl class="grid grid-cols-3 gap-4">
          <div
            v-for="fact in facts"
            :key="fact.key"
            class="space-y-1"
          >
            <dt class="text-sm text-muted">
              {{ t(`learners.invite.facts.${fact.key}`) }}
            </dt>

            <dd class="text-xl font-semibold tabular-nums text-highlighted">
              {{ fact.value }}
            </dd>
          </div>
        </dl>

        <AppEmpty
          v-if="ready.length === 0"
          icon="i-lucide-users-round"
          :title="t('learners.invite.nobody')"
          :description="t('learners.invite.nobodyHint')"
          class="py-8"
        />

        <AppDataTable
          v-else
          v-model:row-selection="selection"
          :data="ready"
          :columns="columns"
          :get-row-id="(item: InvitableGuardian) => item.id"
        >
          <template #guardian-cell="{ row }">
            <span class="block font-medium text-highlighted">{{ row.original.name }}</span>

            <span class="block truncate text-xs text-muted">{{ row.original.email }}</span>
          </template>

          <template #learners-cell="{ row }">
            {{ row.original.learners.join(", ") }}
          </template>
        </AppDataTable>

        <p
          v-if="guardians.length >= INVITABLE_LIMIT"
          class="text-sm text-muted"
        >
          {{ t("learners.invite.limit", { limit: INVITABLE_LIMIT }) }}
        </p>

        <div class="flex justify-end gap-2 border-t border-default pt-4">
          <UButton
            :label="t('common.back')"
            icon="i-lucide-arrow-left"
            color="neutral"
            variant="ghost"
            class="me-auto"
            @click="guardians = null"
          />

          <UButton
            v-if="ready.length > 0"
            :label="t('learners.invite.send', { count: chosen.length }, chosen.length)"
            icon="i-lucide-send"
            :loading="pending"
            :disabled="chosen.length === 0"
            @click="send"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>
