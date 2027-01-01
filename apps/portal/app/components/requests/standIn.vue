<script lang="ts" setup>
import type { StandInPage } from "@athena/contracts";
import { localDate } from "@athena/contracts";

/** Who decides for somebody while they are away. */
const open = defineModel<boolean>("open", { default: false });

const { t, locale } = useI18n();
const confirm = useConfirm();
const { run, pending } = useApiAction();

const { data, status, error, refresh } = useCachedFetch<{ data: StandInPage }>("/api/requests/stand-in", {
  key: "requests-stand-in",
});
const current = computed(() => data.value?.data.current ?? null);
const people = computed(() => (data.value?.data.people ?? []).map(person => ({
  label: person.name,
  value: person.id,
  avatar: personAvatar(person.id, person.name),
})));

const today = localDate("UTC");
const state = reactive<{ userId: string | undefined; from: string; to: string }>({ userId: undefined, from: today, to: "" });
watch(current, (value) => {
  state.userId = value?.user_id;
  state.from = value?.starts_on ?? today;
  state.to = value?.ends_on ?? "";
}, { immediate: true });
const ready = computed<boolean>(() => Boolean(state.userId && state.from && state.to && state.to >= state.from));

async function save(standIn: { user_id: string; starts_on: string; ends_on: string } | null) {
  const result = await run(() => $fetch("/api/requests/stand-in", {
    method: "PUT",
    body: { stand_in: standIn },
  }));
  if (!result) return;
  await refresh();
  open.value = false;
}
async function end() {
  const confirmed = await confirm({
    type: "delete",
    title: t("requests.standIn.end.title", { name: current.value?.name ?? "" }),
    description: t("requests.standIn.end.description"),
    confirmLabel: t("requests.standIn.end.action"),
  });
  if (confirmed) await save(null);
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('requests.standIn.title')"
    :description="t('requests.standIn.description')"
  >
    <template #body>
      <AppLoadError
        v-if="error && !data"
        :title="t('requests.standIn.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <SettingsSkeleton
        v-else-if="status === 'pending' && !data"
        :rows="2"
      />

      <UForm
        v-else
        :state="state"
        class="space-y-5"
        @submit="ready && save({ user_id: state.userId!, starts_on: state.from, ends_on: state.to })"
      >
        <p
          v-if="current"
          class="text-sm text-muted"
        >
          {{ t("requests.standIn.now", { name: current.name, from: formatDay(current.starts_on, locale), to: formatDay(current.ends_on, locale) }) }}
        </p>

        <UFormField
          :label="t('requests.standIn.person')"
          required
        >
          <USelectMenu
            v-model="state.userId"
            :items="people"
            value-key="value"
            :avatar="chosenAvatar(people, state.userId)"
            :placeholder="t('placeholders.choose')"
            class="w-full"
          />
        </UFormField>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            :label="t('requests.standIn.from')"
            required
          >
            <FormDatePicker
              v-model="state.from"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('requests.standIn.to')"
            required
          >
            <FormDatePicker
              v-model="state.to"
              :min="state.from"
              class="w-full"
            />
          </UFormField>
        </div>

        <div class="flex justify-end gap-2">
          <UButton
            v-if="current"
            :label="t('requests.standIn.end.action')"
            color="error"
            variant="ghost"
            @click="end"
          />

          <UButton
            type="submit"
            :label="t('common.save')"
            :loading="pending"
            :disabled="!ready"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
