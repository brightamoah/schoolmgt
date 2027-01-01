<script lang="ts" setup>
import type { InviteSchoolAdminRequest, ModuleKey, PlatformSchool, PlatformSchoolDetails } from "@athena/contracts";
import { inviteSchoolAdminRequestSchema, isTenantOpen } from "@athena/contracts";

const { school } = defineProps<{ school: PlatformSchool }>();
const emit = defineEmits<{ changed: [] }>();
const open = defineModel<boolean>("open", { default: false });

const { t, locale } = useI18n();
const confirm = useConfirm();
const { run, pending } = useApiAction();

const { data, status, error, refresh } = useCachedFetch<{ data: PlatformSchoolDetails }>(() => `/api/platform/schools/${school.id}`, {
  key: `platform-school-${school.id}`,
});
const details = computed<PlatformSchoolDetails | null>(() => data.value?.data ?? null);

const state = reactive<InviteSchoolAdminRequest>({ admin_name: "", admin_email: "" });
watch(details, (value) => {
  state.admin_name = value?.invitation?.name ?? "";
  state.admin_email = value?.invitation?.email ?? "";
}, { immediate: true });
const ready = computed<boolean>(() => inviteSchoolAdminRequestSchema.safeParse(state).success);

const { protocol, port } = useRequestURL();
const url = computed<string | null>(() => {
  if (!school.host) return null;
  return `${protocol}//${school.host}${port
    ? `:${port}`
    : ""}`;
});

const administrator = computed<string>(() => {
  if (!details.value) return "";
  if (details.value.has_admin) return t("platform.schools.details.hasAdmin");
  const { invitation } = details.value;
  if (!invitation) return t("platform.schools.details.noInvitation");
  if (invitation.status === "pending") {
    return t("platform.schools.details.waiting", {
      email: invitation.email,
      date: formatDate(invitation.expires_at, locale.value),
    });
  }
  return invitation.status === "expired"
    ? t("platform.schools.details.expired", { email: invitation.email })
    : t("platform.schools.details.noInvitation");
});

const schoolStatus = computed(() => details.value?.status ?? school.status);
async function setStatus(status: "active" | "suspended") {
  const confirmed = await confirm({
    type: status === "suspended"
      ? "warning"
      : "confirm",
    title: t(`platform.schools.${status}.title`, { name: school.name }),
    description: t(`platform.schools.${status}.description`),
    confirmLabel: t(`platform.schools.${status}.action`),
  });
  if (!confirmed) return;
  const result = await run(() => $fetch<{ data: PlatformSchoolDetails }>(`/api/platform/schools/${school.id}/status`, {
    method: "PUT",
    body: { status },
  }));
  if (!result) return;
  await refresh();
  emit("changed");
}

const savingModule = ref<ModuleKey | null>(null);
async function allow(key: ModuleKey, value: boolean) {
  const allowed = details.value?.allowed_modules;
  if (!allowed) return;
  const name = t(`modules.items.${key}.name`);
  const confirmed = await confirm({
    type: value
      ? "confirm"
      : "warning",
    title: t(`platform.schools.modules.${value
      ? "allow"
      : "block"}.title`, { name, school: school.name }),
    description: t(`platform.schools.modules.${value
      ? "allow"
      : "block"}.description`),
    confirmLabel: t(`platform.schools.modules.${value
      ? "allow"
      : "block"}.action`),
  });
  if (!confirmed) return;
  savingModule.value = key;
  const result = await run(() => $fetch<{ data: PlatformSchoolDetails }>(`/api/platform/schools/${school.id}/modules`, {
    method: "PUT",
    body: {
      allowed: value
        ? [...allowed, key]
        : allowed.filter(item => item !== key),
    },
  }));
  if (result) await refresh();
  savingModule.value = null;
}

async function invite() {
  if (!ready.value) return;
  const result = await run(() => $fetch<{ data: PlatformSchoolDetails }>(`/api/platform/schools/${school.id}/invite`, {
    method: "POST",
    body: { ...state },
  }));
  if (result) await refresh();
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="school.name"
    :description="school.host ?? t('platform.schools.noAddress')"
    :ui="{ content: 'max-w-lg' }"
  >
    <template #body>
      <SettingsSkeleton
        v-if="status === 'pending' && !data"
        :rows="3"
      />

      <AppLoadError
        v-else-if="error"
        :title="t('platform.schools.details.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <div
        v-else-if="details"
        class="space-y-8"
      >
        <UButton
          v-if="url && isTenantOpen(schoolStatus)"
          :label="t('platform.schools.details.open')"
          :to="url"
          external
          target="_blank"
          icon="i-lucide-external-link"
          color="neutral"
          variant="outline"
        />

        <section class="space-y-5">
          <div class="space-y-1">
            <h3 class="text-base font-semibold text-highlighted">
              {{ t("platform.schools.form.administrator") }}
            </h3>

            <p class="text-sm text-pretty text-muted">
              {{ administrator }}
            </p>
          </div>

          <UForm
            v-if="!details.has_admin && school.host && isTenantOpen(schoolStatus)"
            :state="state"
            class="space-y-5"
            @submit="invite"
          >
            <PlatformAdministratorFields
              v-model:name="state.admin_name"
              v-model:email="state.admin_email"
            />

            <p class="text-sm text-muted">
              {{ t("platform.schools.details.replaces") }}
            </p>

            <UButton
              type="submit"
              :label="t('platform.schools.details.send')"
              icon="i-lucide-send"
              :disabled="!ready"
              :loading="pending"
            />
          </UForm>
        </section>

        <section class="space-y-4">
          <div class="space-y-1">
            <h3 class="text-base font-semibold text-highlighted">
              {{ t("platform.schools.modules.title") }}
            </h3>

            <p class="text-sm text-pretty text-muted">
              {{ t("platform.schools.modules.description") }}
            </p>
          </div>

          <AppModuleSwitches
            :on="details.allowed_modules"
            :saving="savingModule"
            class="surface"
            @change="allow"
          />
        </section>

        <section
          v-if="isTenantOpen(schoolStatus) || schoolStatus === 'suspended'"
          class="space-y-4"
        >
          <div class="space-y-1">
            <h3 class="text-base font-semibold text-highlighted">
              {{ t("platform.schools.access") }}
            </h3>

            <p class="text-sm text-pretty text-muted">
              {{ schoolStatus === "suspended" ? t("platform.schools.active.hint") : t("platform.schools.suspended.hint") }}
            </p>
          </div>

          <UButton
            v-if="schoolStatus === 'suspended'"
            :label="t('platform.schools.active.action')"
            icon="i-lucide-lock-open"
            :loading="pending"
            @click="setStatus('active')"
          />

          <UButton
            v-else
            :label="t('platform.schools.suspended.action')"
            icon="i-lucide-lock"
            color="error"
            variant="outline"
            :loading="pending"
            @click="setStatus('suspended')"
          />
        </section>
      </div>
    </template>
  </USlideover>
</template>
