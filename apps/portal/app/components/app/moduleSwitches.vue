<script lang="ts" setup>
import type { ModuleKey } from "@athena/contracts";
import { moduleKeySchema } from "@athena/contracts";

/** One switch per module. The parent asks and saves, so a switch only moves once that succeeded. */
const { on, blocked = [], saving = null } = defineProps<{
  on: readonly ModuleKey[];
  /** Cannot be switched on here. */
  blocked?: readonly ModuleKey[];
  /** The one that is being saved. */
  saving?: ModuleKey | null;
}>();
const emit = defineEmits<{ change: [key: ModuleKey, value: boolean] }>();

const { t } = useI18n();
</script>

<template>
  <ul class="divide-y divide-default">
    <li
      v-for="key in moduleKeySchema.options"
      :key="key"
      class="flex items-start gap-4 p-4 sm:p-5"
    >
      <UIcon
        :name="moduleIcon[key]"
        class="mt-0.5 size-5 shrink-0"
        :class="on.includes(key) ? 'text-primary' : 'text-dimmed'"
      />

      <div class="min-w-0 flex-1 space-y-0.5">
        <p class="font-medium text-highlighted">
          {{ t(`modules.items.${key}.name`) }}
        </p>

        <p class="text-sm text-pretty text-muted">
          {{ blocked.includes(key) ? t("modules.blocked") : t(`modules.items.${key}.description`) }}
        </p>
      </div>

      <USwitch
        :model-value="on.includes(key)"
        :aria-label="t(`modules.items.${key}.name`)"
        :disabled="blocked.includes(key) || saving !== null"
        :loading="saving === key"
        @update:model-value="emit('change', key, $event)"
      />
    </li>
  </ul>
</template>
