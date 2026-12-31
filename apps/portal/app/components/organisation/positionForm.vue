<script lang="ts" setup>
import type { Position, StaffOption } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { createsCycle } from "@athena/contracts";

const { positions, position = null, parentId = null } = defineProps<{
  positions: Position[];
  position?: Position | null;
  /** Who a new position reports to. */
  parentId?: string | null;
}>();

const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const optionWords = useOptionWords();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();
const { institutions } = useCurrentInstitution();

const NONE = "none";

interface PositionState {
  title: string;
  department: string;
  parentId: string;
  institutionId: string;
  holderIds: string[];
}
function defaults(): PositionState {
  return {
    title: position?.title ?? "",
    department: position?.department ?? "",
    parentId: (position
      ? position.parent_id
      : parentId) ?? NONE,
    institutionId: position?.institution_id ?? NONE,
    holderIds: position?.holders.map(holder => holder.user_id) ?? [],
  };
}
const state = reactive<PositionState>(defaults());
watch(open, (value) => {
  if (value) Object.assign(state, defaults());
});

const { data: staffData, status: staffStatus } = useCachedFetch<{ data: StaffOption[] }>("/api/academics/staff", {
  key: "academic-staff",
});
const staffItems = computed<SelectMenuItem[]>(() =>
  (staffData.value?.data ?? []).filter(({ user_id, institution_ids: schools }) =>
    state.institutionId === NONE || schools === null || schools.includes(state.institutionId)
    || state.holderIds.includes(user_id)).map(person => ({
    label: person.name,
    value: person.user_id,
    avatar: personAvatar(person.user_id, person.name),
  })));
const departmentItems = computed<string[]>(() =>
  mergeSuggestions(positions.map(item => item.department), optionWords("departments")));
const parentItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("organisation.form.top"),
    value: NONE,
  },
  ...positions
    .filter(item => !position || !createsCycle(positions, position.id, item.id))
    .map(item => ({
      label: item.title,
      value: item.id,
      description: item.holders.map(holder => holder.name).join(", ") || undefined,
    })),
]);
const schoolItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("organisation.form.allSchools"),
    value: NONE,
  },
  ...institutions.value.map(item => ({ label: item.name, value: item.id })),
]);

function idOrNull(value: string): string | null {
  return value === NONE
    ? null
    : value;
}

async function submit() {
  if (position && !(await confirmSave(position.title))) return;
  const body = {
    title: state.title,
    department: state.department,
    parent_id: idOrNull(state.parentId),
    institution_id: idOrNull(state.institutionId),
    holder_ids: state.holderIds,
  };
  const result = await run(() => (position
    ? $fetch(`/api/organisation/positions/${position.id}`, { method: "PUT", body })
    : $fetch("/api/organisation/positions", { method: "POST", body })));
  if (result) {
    emit("saved");
    open.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="position ? t('organisation.form.edit') : t('organisation.form.add')"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-4"
        @submit="submit"
      >
        <UFormField
          :label="t('organisation.form.title')"
          required
        >
          <UInput
            v-model="state.title"
            :maxlength="120"
            :placeholder="t('organisation.form.titlePlaceholder')"
            required
            class="w-full"
          />
        </UFormField>

        <UFormField :label="t('organisation.form.reportsTo')">
          <USelectMenu
            v-model="state.parentId"
            :items="parentItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('organisation.form.holders')"
          :help="t('organisation.form.holdersHelp')"
        >
          <USelectMenu
            v-model="state.holderIds"
            :items="staffItems"
            value-key="value"
            multiple
            :loading="staffStatus === 'pending'"
            :placeholder="t('organisation.vacant')"
            class="w-full"
          />
        </UFormField>

        <UFormField :label="t('organisation.form.department')">
          <FormSuggestInput
            v-model="state.department"
            :suggestions="departmentItems"
            :placeholder="t('placeholders.department')"
            :maxlength="80"
          />
        </UFormField>

        <UFormField
          v-if="institutions.length > 1"
          :label="t('organisation.form.school')"
        >
          <USelectMenu
            v-model="state.institutionId"
            :items="schoolItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <div class="flex justify-end gap-2 pt-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="position ? t('common.save') : t('common.add')"
            :loading="pending"
            :disabled="state.title.trim().length < 2"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
