<script lang="ts" setup>
import type { Permission } from "@athena/contracts";
import type { DevicePerson } from "~/lib/device/vault";
import { hasPermission } from "@athena/contracts";
import { PIN_LENGTH } from "~/lib/device/vault";

definePageMeta({
  layout: "auth",
  pageTitle: "offline.unlock.title",
  pageDescription: "offline.unlock.description",
});

const { t, locale } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const router = useRouter();
const { user } = useUserSession();
const { online, people, unlock, checkConnection } = useOffline();

const known = ref<DevicePerson[] | null>(null);
const chosen = ref<string | undefined>();
const pin = ref<number[]>([]);
const pending = ref<boolean>(false);
const checking = ref<boolean>(false);
const errorMessage = ref<string>("");

onMounted(async () => {
  // While somebody is signed in, only their own data may open: the rest belongs to colleagues.
  known.value = (await people()).filter(person => !user.value || person.id === user.value.id);
  chosen.value = known.value[0]?.id;
});

watch(chosen, () => {
  errorMessage.value = "";
  pin.value = [];
});

/** Only pages of this site that this person may open right now; a colleague may have asked for another one. */
function target(): string {
  const to = String(route.query["to"] ?? "");
  const page = /^\/(?![/\\])/.test(to)
    ? router.resolve(to)
    : null;
  const needed = [page?.meta.permission ?? []].flat() as Permission[];
  const allowed = page
    && (online.value || opensOffline(page.name))
    && (needed.length === 0 || needed.some(permission => hasPermission(user.value?.permissions ?? [], permission)));
  return allowed
    ? to
    : localePath(offlineHome(user.value));
}

const items = computed(() => (known.value ?? []).map(person => ({
  label: person.name,
  value: person.id,
  avatar: personAvatar(person.id, person.name),
})));

async function submit() {
  if (!chosen.value || pending.value || pin.value.join("").length < PIN_LENGTH) return;
  pending.value = true;
  errorMessage.value = "";
  try {
    const refused = await unlock(chosen.value, pin.value.join(""));
    if (!refused) {
      // Keeps loading until the next page has replaced this one.
      if (await navigateTo(target(), { replace: true })) pending.value = false;
      return;
    }
    errorMessage.value = refused.problem === "wait"
      ? t("offline.unlock.wait", {
          time: formatDateTime(new Date(refused.waitUntil!).toISOString(), locale.value),
        })
      : t(`offline.unlock.${refused.problem}`);
    pin.value = [];
    pending.value = false;
  }
  catch (error) {
    pending.value = false;
    throw error;
  }
}

async function signIn() {
  checking.value = true;
  try {
    if (await checkConnection()) await navigateTo(localePath("/auth/login"), { external: true });
    else errorMessage.value = t("offline.unlock.stillOffline");
  }
  finally {
    checking.value = false;
  }
}
</script>

<template>
  <div class="space-y-5">
    <UAlert
      v-if="errorMessage"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="errorMessage"
    />

    <SettingsSkeleton
      v-if="!known"
      :rows="2"
    />

    <AppEmpty
      v-else-if="known.length === 0"
      icon="i-lucide-cloud-off"
      :title="t('offline.unlock.nobody.title')"
      :description="t('offline.unlock.nobody.description')"
    />

    <UForm
      v-else
      :state="{ chosen, pin }"
      class="space-y-5"
      @submit="submit"
    >
      <UFormField
        :label="t('offline.unlock.who')"
        name="chosen"
        required
      >
        <USelectMenu
          v-model="chosen"
          :items="items"
          value-key="value"
          :avatar="chosenAvatar(items, chosen)"
          :placeholder="t('placeholders.choose')"
          size="lg"
          class="w-full"
        />
      </UFormField>

      <UFormField
        :label="t('offline.unlock.pin')"
        name="pin"
        required
      >
        <UPinInput
          v-model="pin"
          type="number"
          mask
          :length="PIN_LENGTH"
          size="lg"
          autofocus
          @complete="submit"
        />
      </UFormField>

      <UButton
        type="submit"
        :label="t('offline.unlock.action')"
        :loading="pending"
        :disabled="pin.join('').length < PIN_LENGTH"
        size="lg"
        block
      />
    </UForm>

    <p
      v-if="known?.length"
      class="text-center text-sm text-muted text-pretty"
    >
      {{ t("offline.unlock.forgot") }}
    </p>

    <UButton
      :label="t(online ? 'offline.unlock.signIn' : 'offline.unlock.tryAgain')"
      color="neutral"
      variant="ghost"
      :loading="checking"
      block
      @click="signIn"
    />
  </div>
</template>
