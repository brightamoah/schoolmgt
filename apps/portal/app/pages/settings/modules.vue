<script lang="ts" setup>
import type { ModuleKey } from "@athena/contracts";

definePageMeta({
  middleware: ["auth", "permission"],
  permission: "settings.manage",
});

const { t } = useI18n();
const confirm = useConfirm();
const { run } = useApiAction();
const { current, loading, error, refresh } = useCurrentInstitution();

const saving = ref<ModuleKey | null>(null);

async function change(key: ModuleKey, value: boolean) {
  const school = current.value;
  if (!school) return;
  const name = t(`modules.items.${key}.name`);
  const confirmed = await confirm({
    type: value
      ? "confirm"
      : "warning",
    title: t(`modules.${value
      ? "switchOn"
      : "switchOff"}.title`, { name, school: school.name }),
    description: t(`modules.${value
      ? "switchOn"
      : "switchOff"}.description`),
    confirmLabel: t(`modules.${value
      ? "switchOn"
      : "switchOff"}.action`),
  });
  if (!confirmed) return;

  saving.value = key;
  const result = await run(() => $fetch(`/api/admin/institutions/${school.id}/modules`, {
    method: "PUT",
    body: {
      modules: value
        ? [...school.modules, key]
        : school.modules.filter(item => item !== key),
    },
  }));
  if (result) await refresh();
  saving.value = null;
}
</script>

<template>
  <div class="space-y-4">
    <UPageCard
      variant="naked"
      :title="t('modules.title')"
      :description="current ? t('modules.description', { school: current.name }) : undefined"
    />

    <AppLoadError
      v-if="error && !current"
      :title="t('modules.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <SettingsSkeleton
      v-else-if="loading"
      :rows="6"
    />

    <AppEmpty
      v-else-if="!current"
      icon="i-lucide-school"
      :title="t('academics.noSchool.title')"
      :description="t('academics.noSchool.description')"
      class="surface py-16"
    />

    <template v-else>
      <AppModuleSwitches
        :on="current.modules"
        :blocked="current.blocked_modules"
        :saving="saving"
        class="surface"
        @change="change"
      />

      <p class="text-sm text-muted">
        {{ t("modules.always") }}
      </p>
    </template>
  </div>
</template>
