<script lang="ts" setup>
import type { ModuleKey } from "@athena/contracts";

/** Shown instead of a page whose part of the system the school does not use. */
const { module } = defineProps<{ module: ModuleKey }>();

const { t } = useI18n();
const { can } = usePermissions();
const localePath = useLocalePath();
</script>

<template>
  <AppEmpty
    :icon="moduleIcon[module]"
    :title="t('modules.off.title', { name: t(`modules.items.${module}.name`) })"
    :description="can('settings.manage') ? t('modules.off.admin') : t('modules.off.description')"
    class="surface py-16"
  >
    <UButton
      v-if="can('settings.manage')"
      :label="t('modules.off.open')"
      :to="localePath('/settings/modules')"
      color="neutral"
      variant="outline"
    />
  </AppEmpty>
</template>
