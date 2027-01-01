<script lang="ts" setup>
import type { AccountProfile } from "@athena/contracts";
import { isStaffRole, localDate } from "@athena/contracts";

const { profile } = defineProps<{
  profile: AccountProfile;
}>();

const emit = defineEmits<{
  saved: [];
}>();

const { t, locale } = useI18n();
const confirmSave = useConfirmSave();
const { showResult } = useServerToast();
const { fetch: refreshSession } = useUserSession();

/** Families have their children's record instead. */
const isStaff = computed<boolean>(() => isStaffRole(profile.role));
const state = reactive<{ name: string; dateOfBirth: string }>({
  name: profile.name,
  dateOfBirth: profile.date_of_birth ?? "",
});
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");

// The whole profile, so a refresh also resets a name that was typed but not saved.
watch(() => profile, (next) => {
  state.name = next.name;
  state.dateOfBirth = next.date_of_birth ?? "";
});

const changed = computed<boolean>(() => state.name.trim() !== profile.name
  || state.dateOfBirth !== (profile.date_of_birth ?? ""));

const details = computed(() => [
  {
    key: "role",
    label: t("settings.profile.role"),
    value: t(`roles.${profile.role}`),
  },
  {
    key: "memberSince",
    label: t("settings.profile.memberSince"),
    value: formatDate(profile.member_since, locale.value),
  },
  {
    key: "lastLogin",
    label: t("settings.profile.lastLogin"),
    value: profile.last_login_at
      ? formatRelativeTime(profile.last_login_at, locale.value)
      : "—",
  },
]);

async function submit() {
  if (!(await confirmSave(profile.name))) return;
  errorMessage.value = "";
  pending.value = true;

  try {
    const result = await $fetch("/api/account/profile", {
      method: "PUT",
      body: {
        name: state.name.trim(),
        ...(isStaff.value
          ? { date_of_birth: state.dateOfBirth || null }
          : {}),
      },
    });
    await refreshSession();
    emit("saved");
    showResult(result);
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("settings.profile.saveError"));
  }
  finally {
    pending.value = false;
  }
}

useUnsavedChanges(() => changed.value);
</script>

<template>
  <div class="space-y-10">
    <UForm
      :state="state"
      class="space-y-4"
      @submit="submit"
    >
      <UPageCard
        :title="t('settings.profile.title')"
        :description="t('settings.profile.description')"
        variant="naked"
        orientation="horizontal"
      >
        <UButton
          type="submit"
          :label="t('common.save')"
          :loading="pending"
          :disabled="!changed"
          class="w-fit lg:ms-auto"
        />
      </UPageCard>

      <div v-auto-animate>
        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="errorMessage"
        />
      </div>

      <UPageCard
        variant="subtle"
        :ui="{ container: 'divide-y divide-default gap-0 p-0 sm:p-0' }"
      >
        <UFormField
          :label="t('common.fullName')"
          :description="t('settings.profile.nameHint')"
          name="name"
          required
          class="flex items-start justify-between gap-4 p-5 max-sm:flex-col"
          :ui="{ container: 'w-full sm:max-w-xs' }"
        >
          <UInput
            v-model="state.name"
            :placeholder="t('placeholders.fullName')"
            autocomplete="name"
            :minlength="2"
            :maxlength="120"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('common.email')"
          :description="t('settings.profile.emailHint')"
          name="email"
          class="flex items-start justify-between gap-4 p-5 max-sm:flex-col"
          :ui="{ container: 'w-full sm:max-w-xs' }"
        >
          <UInput
            :model-value="profile.email"
            disabled
            class="w-full"
          >
            <template #trailing>
              <UTooltip :text="profile.email_verified ? t('settings.profile.verified') : t('settings.profile.unverified')">
                <UIcon
                  :name="profile.email_verified ? 'i-lucide-badge-check' : 'i-lucide-circle-alert'"
                  class="size-4"
                  :class="profile.email_verified ? 'text-success' : 'text-warning'"
                />
              </UTooltip>
            </template>
          </UInput>
        </UFormField>

        <UFormField
          v-if="isStaff"
          :label="t('birthdays.dateOfBirth')"
          :description="t('birthdays.privacy')"
          name="dateOfBirth"
          class="flex items-start justify-between gap-4 p-5 max-sm:flex-col"
          :ui="{ container: 'w-full sm:max-w-xs' }"
        >
          <FormDatePicker
            v-model="state.dateOfBirth"
            min="1900-01-01"
            :max="localDate('UTC')"
            clearable
            class="w-full"
          />
        </UFormField>
      </UPageCard>
    </UForm>

    <section class="space-y-4">
      <UPageCard
        :title="t('settings.profile.membershipTitle')"
        :description="t('settings.profile.membershipDescription')"
        variant="naked"
      />

      <dl class="grid divide-y divide-default surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div
          v-for="detail in details"
          :key="detail.key"
          class="space-y-1 p-5"
        >
          <dt class="text-sm text-muted">
            {{ detail.label }}
          </dt>

          <dd class="font-medium text-highlighted">
            {{ detail.value }}
          </dd>
        </div>
      </dl>
    </section>
  </div>
</template>
