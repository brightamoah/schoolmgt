<script lang="ts" setup>
import type { RequestSetup, RequestType } from "@athena/contracts";

definePageMeta({
  middleware: ["auth", "permission"],
  permission: "requests.manage",
});

const { t } = useI18n();
const confirm = useConfirm();
const { run } = useApiAction();
const { current, loading: schoolLoading } = useCurrentInstitution();
const institutionId = computed<string | undefined>(() => current.value?.id);
const money = useMoney(() => current.value?.currency ?? "GHS");

const { data, status, error, refresh } = useCachedFetch<{ data: RequestSetup }>("/api/requests/setup", {
  key: () => `requests-types-${institutionId.value}`,
  query: { institution_id: institutionId, choices: "true" },
  immediate: Boolean(institutionId.value),
});
useWhenSchoolKnown(institutionId, [refresh]);
const types = computed<RequestType[]>(() => data.value?.data.types ?? []);
const loading = computed<boolean>(() => schoolLoading.value || (status.value === "pending" && !data.value));

const formOpen = ref<boolean>(false);
const editing = ref<RequestType | null>(null);
function edit(type: RequestType | null) {
  editing.value = type;
  formOpen.value = true;
}
async function remove(type: RequestType) {
  const confirmed = await confirm({
    type: "delete",
    title: t("requests.types.delete.title", { name: type.name }),
    description: t("requests.types.delete.description"),
  });
  if (!confirmed) return;
  if (await run(() => $fetch(`/api/requests/types/${type.id}`, { method: "DELETE" }))) await refresh();
}
function steps(type: RequestType): string {
  return type.steps.map(step => step.min_amount_minor === null
    ? stepName(step, t)
    : t("requests.types.stepFrom", {
        name: stepName(step, t),
        amount: money(step.min_amount_minor),
      })).join(" → ");
}
</script>

<template>
  <div class="space-y-4">
    <UPageCard
      variant="naked"
      orientation="horizontal"
      :title="t('requests.types.title')"
      :description="t('requests.types.intro')"
    >
      <UButton
        :label="t('requests.types.add')"
        icon="i-lucide-plus"
        :disabled="!data"
        class="w-fit lg:ms-auto"
        @click="edit(null)"
      />
    </UPageCard>

    <AppLoadError
      v-if="error && !data"
      :title="t('requests.types.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <SettingsSkeleton
      v-else-if="loading"
      :rows="4"
    />

    <AppEmpty
      v-else-if="types.length === 0"
      icon="i-lucide-clipboard-pen"
      :title="t('requests.types.empty.title')"
      :description="t('requests.types.empty.description')"
      class="surface py-16"
    />

    <ul
      v-else
      class="divide-y divide-default surface"
    >
      <li
        v-for="type in types"
        :key="type.id"
        class="flex items-start gap-4 p-4 sm:p-5"
      >
        <div class="min-w-0 flex-1 space-y-1">
          <p class="flex flex-wrap items-center gap-2 font-medium text-highlighted">
            {{ type.name }}

            <UBadge
              v-if="!type.active"
              :label="t('requests.types.off')"
              color="neutral"
              variant="subtle"
              size="sm"
            />
          </p>

          <p
            v-if="type.description"
            class="text-sm text-muted"
          >
            {{ type.description }}
          </p>

          <p class="text-sm text-toned">
            {{ steps(type) }}
          </p>
        </div>

        <div class="flex shrink-0 gap-1">
          <UButton
            icon="i-lucide-pencil"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="`${t('common.edit')}: ${type.name}`"
            @click="edit(type)"
          />

          <UButton
            icon="i-lucide-trash-2"
            color="error"
            variant="ghost"
            size="sm"
            :aria-label="`${t('common.delete')}: ${type.name}`"
            @click="remove(type)"
          />
        </div>
      </li>
    </ul>

    <RequestsTypeForm
      v-if="current && data?.data.choices"
      v-model:open="formOpen"
      :institution="current"
      :choices="data.data.choices"
      :type="editing"
      @saved="refresh()"
    />
  </div>
</template>
