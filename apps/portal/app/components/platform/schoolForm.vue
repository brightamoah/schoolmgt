<script lang="ts" setup>
import type { CreateSchoolRequest, PlatformSchoolDetails, SchoolRequest } from "@athena/contracts";
import { createSchoolRequestSchema } from "@athena/contracts";

/** Creates a school, from nothing or by approving a request whose details can still be corrected. */
const { hostSuffix, request = null } = defineProps<{ hostSuffix: string; request?: SchoolRequest | null }>();
const emit = defineEmits<{ created: [school: PlatformSchoolDetails] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const { run, pending } = useApiAction();

const wording = computed<"form" | "approve">(() => request
  ? "approve"
  : "form");

function startState(): CreateSchoolRequest {
  return {
    name: request?.name ?? "",
    slug: request?.slug ?? "",
    timezone: request?.timezone ?? "Africa/Accra",
    default_locale: request?.default_locale ?? "en",
    admin_name: request?.admin_name ?? "",
    admin_email: request?.admin_email ?? "",
  };
}
const state = reactive<CreateSchoolRequest>(startState());
watch(open, (value) => {
  if (value) Object.assign(state, startState());
});
const ready = computed<boolean>(() => createSchoolRequestSchema.safeParse(state).success);

async function submit() {
  if (!ready.value) return;
  const url = request
    ? `/api/platform/requests/${request.id}/approve`
    : "/api/platform/schools";
  const result = await run(() => $fetch<{ data: PlatformSchoolDetails }>(url, {
    method: "POST",
    body: { ...state },
  }));
  if (result) {
    emit("created", result.data);
    open.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(`platform.schools.${wording}.title`)"
    :description="t(`platform.schools.${wording}.description`)"
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-8"
        @submit="submit"
      >
        <section class="space-y-5">
          <h3 class="text-base font-semibold text-highlighted">
            {{ t("platform.schools.form.school") }}
          </h3>

          <PlatformSchoolFields
            v-model:name="state.name"
            v-model:slug="state.slug"
            v-model:timezone="state.timezone"
            v-model:locale="state.default_locale"
            :host-suffix="hostSuffix"
          />
        </section>

        <section class="space-y-5">
          <div class="space-y-1">
            <h3 class="text-base font-semibold text-highlighted">
              {{ t("platform.schools.form.administrator") }}
            </h3>

            <p class="text-sm text-muted">
              {{ t("platform.schools.form.administratorHint") }}
            </p>
          </div>

          <PlatformAdministratorFields
            v-model:name="state.admin_name"
            v-model:email="state.admin_email"
          />
        </section>

        <div class="flex justify-end gap-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="request ? t('platform.schools.approve.action') : t('platform.schools.create')"
            :icon="request ? 'i-lucide-check' : 'i-lucide-plus'"
            :disabled="!ready"
            :loading="pending"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
