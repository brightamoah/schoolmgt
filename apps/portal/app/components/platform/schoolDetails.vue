<script lang="ts" setup>
import type { InviteSchoolAdminRequest, PlatformSchool, PlatformSchoolDetails } from "@athena/contracts";
import { inviteSchoolAdminRequestSchema, isTenantOpen } from "@athena/contracts";

const { school } = defineProps<{ school: PlatformSchool }>();
const open = defineModel<boolean>("open", { default: false });

const { t, locale } = useI18n();
const { run, pending } = useApiAction();

const { data, status, error, refresh } = useFetch<{ data: PlatformSchoolDetails }>(() => `/api/platform/schools/${school.id}`, {
  method: "GET",
  key: `platform-school-${school.id}`,
  lazy: true,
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
          v-if="url && isTenantOpen(school.status)"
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
            v-if="!details.has_admin && school.host && isTenantOpen(school.status)"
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
      </div>
    </template>
  </USlideover>
</template>
