<script lang="ts" setup>
import type { MailSettingsView } from "@athena/contracts";

const { initial } = defineProps<{
  initial: MailSettingsView;
}>();

const emit = defineEmits<{
  saved: [];
}>();

type SmtpPort = 465 | 587;

interface MailSettingsState {
  host: string;
  port: SmtpPort;
  username: string;
  password: string;
  fromName: string;
  fromEmail: string;
  replyTo: string;
}

const { t } = useI18n();

function toSmtpPort(port: number | null): SmtpPort {
  return port === 465
    ? 465
    : 587;
}

const portOptions = computed(() => [
  {
    label: t("admin.mail.portStartTls"),
    value: 587,
  },
  {
    label: t("admin.mail.portTls"),
    value: 465,
  },
]);

const state = reactive<MailSettingsState>({
  host: initial.host ?? "",
  port: toSmtpPort(initial.port),
  username: initial.username ?? "",
  password: "",
  fromName: initial.from_name,
  fromEmail: initial.from_email,
  replyTo: initial.reply_to ?? "",
});

const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
const saved = ref<boolean>(false);

watch(
  () => initial,
  (value) => {
    state.host = value.host ?? "";
    state.port = toSmtpPort(value.port);
    state.username = value.username ?? "";
    state.fromName = value.from_name;
    state.fromEmail = value.from_email;
    state.replyTo = value.reply_to ?? "";
  },
  { deep: true },
);

async function submit() {
  pending.value = true;
  errorMessage.value = "";
  saved.value = false;

  try {
    await $fetch("/api/admin/mail-settings", {
      method: "PUT",
      body: {
        host: state.host,
        port: state.port,
        username: state.username,
        password: state.password,
        from_name: state.fromName,
        from_email: state.fromEmail,
        ...(state.replyTo
          ? { reply_to: state.replyTo }
          : {}),
      },
    });

    state.password = "";
    saved.value = true;
    emit("saved");
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("admin.mail.saveError"));
  }
  finally {
    pending.value = false;
  }
}
</script>

<template>
  <div class="space-y-6">
    <UAlert
      v-if="saved"
      color="success"
      variant="subtle"
      :title="t('admin.mail.saveSuccess')"
    />

    <UAlert
      v-if="errorMessage"
      color="error"
      variant="subtle"
      :title="errorMessage"
    />

    <UForm
      :state="state"
      class="space-y-5"
      @submit="submit"
    >
      <div class="grid gap-5 sm:grid-cols-[1fr_14rem]">
        <UFormField
          :label="t('admin.mail.smtpHost')"
          name="host"
          required
        >
          <UInput
            v-model="state.host"
            icon="i-lucide-server"
            leading
            type="text"
            class="w-full"
            placeholder="smtp.example.com"
            required
          />
        </UFormField>

        <UFormField
          :label="t('admin.mail.port')"
          name="port"
          required
        >
          <USelect
            v-model="state.port"
            :items="portOptions"
            class="w-full"
          />
        </UFormField>
      </div>

      <UFormField
        :label="t('admin.mail.username')"
        name="username"
        required
      >
        <UInput
          v-model="state.username"
          icon="i-lucide-user"
          leading
          type="text"
          autocomplete="off"
          class="w-full"
          required
        />
      </UFormField>

      <UFormField
        :label="t('admin.mail.smtpPassword')"
        name="password"
        :help="t('admin.mail.passwordHint')"
        required
      >
        <UInput
          v-model="state.password"
          icon="i-lucide-lock"
          leading
          type="password"
          autocomplete="new-password"
          class="w-full"
          required
        />
      </UFormField>

      <div class="grid gap-5 sm:grid-cols-2">
        <UFormField
          :label="t('admin.mail.fromName')"
          name="fromName"
          required
        >
          <UInput
            v-model="state.fromName"
            type="text"
            class="w-full"
            required
          />
        </UFormField>

        <UFormField
          :label="t('admin.mail.fromEmail')"
          name="fromEmail"
          required
        >
          <UInput
            v-model="state.fromEmail"
            icon="i-lucide-mail"
            leading
            type="email"
            class="w-full"
            required
          />
        </UFormField>
      </div>

      <UFormField
        :label="t('admin.mail.replyTo')"
        name="replyTo"
        :hint="t('common.optional')"
      >
        <UInput
          v-model="state.replyTo"
          icon="i-lucide-reply"
          leading
          type="email"
          class="w-full"
        />
      </UFormField>

      <UButton
        type="submit"
        :label="pending ? t('common.saving') : t('admin.mail.save')"
        :loading="pending"
      />
    </UForm>
  </div>
</template>
