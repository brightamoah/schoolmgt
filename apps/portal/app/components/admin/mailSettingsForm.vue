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
const confirmSave = useConfirmSave();
const { showResult } = useServerToast();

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

useUnsavedChanges(() =>
  state.password !== ""
  || state.host !== (initial.host ?? "")
  || state.port !== toSmtpPort(initial.port)
  || state.username !== (initial.username ?? "")
  || state.fromName !== initial.from_name
  || state.fromEmail !== initial.from_email
  || state.replyTo !== (initial.reply_to ?? ""));

async function submit() {
  if (!(await confirmSave())) return;
  pending.value = true;
  errorMessage.value = "";

  try {
    const result = await $fetch("/api/admin/mail-settings", {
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
    showResult(result);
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
  <div
    v-auto-animate
    class="space-y-6"
  >
    <UAlert
      v-if="errorMessage"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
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
          <USelectMenu
            v-model="state.port"
            :items="portOptions"
            value-key="value"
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
          :placeholder="t('placeholders.mailUsername')"
          icon="i-lucide-user"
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
        <FormPasswordInput
          v-model="state.password"
          :placeholder="t('placeholders.mailPassword')"
          autocomplete="new-password"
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
            :placeholder="t('placeholders.senderName')"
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
            :placeholder="t('placeholders.senderEmail')"
            icon="i-lucide-mail"
            type="email"
            class="w-full"
            required
          />
        </UFormField>
      </div>

      <UFormField
        :label="t('admin.mail.replyTo')"
        name="replyTo"
      >
        <UInput
          v-model="state.replyTo"
          :placeholder="t('placeholders.replyTo')"
          icon="i-lucide-reply"
          type="email"
          class="w-full"
        />
      </UFormField>

      <div class="flex justify-end border-t border-default pt-5">
        <UButton
          type="submit"
          :label="t('admin.mail.save')"
          :loading="pending"
        />
      </div>
    </UForm>
  </div>
</template>
