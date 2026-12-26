<script lang="ts" setup>
import type { SetupKey } from "~/utils/setupSheets";

/** Opens the Excel import of one list, for people who may change that list. */
const { list } = defineProps<{
  list: SetupKey;
}>();

const { t } = useI18n();
const localePath = useLocalePath();
const { can } = usePermissions();
</script>

<template>
  <UButton
    v-if="can(setupSheets[list].permission)"
    :label="t('setup.action')"
    icon="i-lucide-file-spreadsheet"
    color="neutral"
    variant="outline"
    :to="localePath({ path: '/setup', query: { list } })"
  />
</template>
