<script lang="ts" setup>
import type { ModuleKey, Permission } from "@athena/contracts";
import { permissionSchema, withNeededPermissions, withoutPermission } from "@athena/contracts";

/** Permissions grouped by area. Those the signed-in person does not hold are read-only. */
const { readonly = false } = defineProps<{
  readonly?: boolean;
}>();

const model = defineModel<Permission[]>({ required: true });

const { t } = useI18n();
const { can } = usePermissions();

const AREAS = [
  "settings",
  "people",
  "organisation",
  "academics",
  "schedule",
  "learners",
  "attendance",
  "assessment",
  "admissions",
  "announcements",
  "requests",
  "finance",
  "audit",
] as const;

/** Areas that belong to a part of the system a school can switch off. */
const AREA_MODULES: Partial<Record<typeof AREAS[number], ModuleKey>> = {
  attendance: "attendance",
  assessment: "assessment",
  admissions: "admissions",
  announcements: "announcements",
  finance: "fees",
  requests: "requests",
};
const { usedAnywhere } = useModules();
const shownAreas = computed(() => AREAS.filter((area) => {
  const module = AREA_MODULES[area];
  return !module || usedAnywhere(module);
}));

const groups = computed(() => shownAreas.value.map(area => ({
  area,
  permissions: permissionSchema.options.filter(permission =>
    permission.startsWith(`${area}.`) || (area === "people" && permission === "roles.manage")),
})));

function key(permission: Permission): string {
  return permission.replace(".", "_");
}

function toggle(permission: Permission, checked: boolean | "indeterminate") {
  model.value = checked === true
    ? withNeededPermissions([...model.value, permission])
    : withoutPermission(model.value, permission);
}
</script>

<template>
  <div class="divide-y divide-default">
    <fieldset
      v-for="group in groups"
      :key="group.area"
      class="grid gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[9rem_1fr]"
    >
      <legend class="contents">
        <span class="text-sm font-medium text-highlighted">{{ t(`permissions.areas.${group.area}`) }}</span>
      </legend>

      <div class="space-y-2.5">
        <UCheckbox
          v-for="permission in group.permissions"
          :key="permission"
          :model-value="model.includes(permission)"
          :label="t(`permissions.items.${key(permission)}`)"
          :disabled="readonly || !can(permission)"
          @update:model-value="value => toggle(permission, value)"
        />
      </div>
    </fieldset>
  </div>
</template>
