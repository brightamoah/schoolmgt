<script lang="ts" setup>
import type { Announcement, AnnouncementAudience, ClassGroup, EducationLevel } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import type { RequestQueued } from "~/composables/useOffline";
import { announcementAudienceSchema } from "@athena/contracts";
import { uuidv7 } from "@athena/domain-kit";

const { institutionId, today, announcement = null, unsent = null } = defineProps<{
  institutionId: string;
  today: string;
  announcement?: Announcement | null;
  /** Written on this device and not at the school yet. */
  unsent?: RequestQueued | null;
}>();
/** `email` says that guardians should be emailed now. */
const emit = defineEmits<{ saved: [announcement: Announcement | null, email: boolean] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const terms = useAcademicTerms();
const confirmSave = useConfirmSave();
const { run, pending: saving } = useApiAction();
const saveRequest = useSaveRequest();
const { online } = useOffline();
/** Made once for each new announcement, so trying again never publishes it twice. */
const newId = ref<string>(uuidv7());
const adding = ref<boolean>(false);
const pending = computed<boolean>(() => saving.value || adding.value);

const WHOLE_SCHOOL = "all";

type State = {
  title: string;
  body: string;
  audience: AnnouncementAudience;
  /** `all`, `level:<id>` or `class:<id>`. */
  target: string;
  expiresOn: string;
  pinned: boolean;
  email: boolean;
};
type Written = Pick<Announcement, "title" | "body" | "audience" | "class_group_id" | "level_id" | "expires_on" | "pinned">;
function defaults(): State {
  const written = announcement ?? unsent?.payload.body as Written | undefined;
  return {
    title: written?.title ?? "",
    body: written?.body ?? "",
    audience: written?.audience ?? "everyone",
    target: written?.class_group_id
      ? `class:${written.class_group_id}`
      : written?.level_id
        ? `level:${written.level_id}`
        : WHOLE_SCHOOL,
    expiresOn: written?.expires_on ?? "",
    pinned: written?.pinned ?? false,
    email: false,
  };
}
const state = reactive<State>(defaults());
watch(open, (value) => {
  if (!value) return;
  Object.assign(state, defaults());
  newId.value = uuidv7();
});

const query = {
  institution_id: computed(() => institutionId),
};
const { data: levelData } = useCachedFetch<{ data: EducationLevel[] }>("/api/academics/levels", {
  key: () => `academic-levels-${institutionId}`,
  query,
});
const { data: classData } = useCachedFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
  key: () => `academic-classes-${institutionId}-all`,
  query,
});
const targetItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("schedule.activity.wholeSchool"),
    value: WHOLE_SCHOOL,
  },
  ...(levelData.value?.data ?? []).map(item => ({ label: item.name, value: `level:${item.id}`, icon: "i-lucide-layers" })),
  ...(classData.value?.data ?? [])
    .filter(item => item.status === "active" || item.id === announcement?.class_group_id)
    .map(item => ({ label: item.name, value: `class:${item.id}`, icon: "i-lucide-users-round" })),
]);
const audienceItems = computed<SelectMenuItem[]>(() =>
  announcementAudienceSchema.options.map(value => ({
    label: t(`announcements.audiences.${value}`),
    value,
  })));

const ready = computed<boolean>(() => state.title.trim().length > 2 && state.body.trim().length > 2);
const canEmail = computed<boolean>(() => online.value && !announcement && state.audience !== "staff");

async function submit() {
  if (announcement && !(await confirmSave(announcement.title))) return;
  const [kind, id] = state.target.split(":");
  const body = {
    institution_id: institutionId,
    title: state.title,
    body: state.body,
    audience: state.audience,
    level_id: kind === "level"
      ? id
      : null,
    class_group_id: kind === "class"
      ? id
      : null,
    expires_on: state.expiresOn || null,
    pinned: state.pinned,
  };
  const email = canEmail.value && state.email;
  if (announcement) {
    const result = await run(() => $fetch<{ data: Announcement }>(`/api/announcements/${announcement.id}`, { method: "PUT", body }));
    if (!result) return;
    open.value = false;
    emit("saved", result.data, false);
    return;
  }
  const own = unsent?.target ?? newId.value;
  adding.value = true;
  const saved = await saveRequest.run<{ data: Announcement }>(own, {
    action: "announcement",
    method: "POST",
    path: "/api/announcements",
    body: { ...body, id: own },
    institution_id: institutionId,
    name: state.title.trim(),
    open: "/announcements",
  });
  adding.value = false;
  if (!saved) return;
  open.value = false;
  emit("saved", saved.state === "sent"
    ? saved.result?.data ?? null
    : null, email);
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="announcement ? t('announcements.edit') : t('announcements.add')"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-4"
        @submit="submit"
      >
        <UFormField
          :label="t('announcements.fields.title')"
          required
        >
          <UInput
            v-model="state.title"
            :placeholder="t('placeholders.announcementTitle')"
            :maxlength="140"
            required
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('announcements.fields.body')"
          required
        >
          <UTextarea
            v-model="state.body"
            :placeholder="t('placeholders.announcementBody')"
            :maxlength="2000"
            :rows="5"
            autoresize
            class="w-full"
          />
        </UFormField>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            :label="t('announcements.fields.audience')"
            required
          >
            <USelectMenu
              v-model="state.audience"
              :items="audienceItems"
              value-key="value"
              :search-input="false"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('announcements.fields.target', { class: terms.class.toLowerCase() })"
            required
          >
            <USelectMenu
              v-model="state.target"
              :items="targetItems"
              value-key="value"
              :placeholder="t('placeholders.choose')"
              class="w-full"
            />
          </UFormField>

          <UFormField :label="t('announcements.fields.expiresOn')">
            <FormDatePicker
              v-model="state.expiresOn"
              :min="today"
            />
          </UFormField>
        </div>

        <div
          v-auto-animate
          class="space-y-3"
        >
          <USwitch
            v-model="state.pinned"
            :label="t('announcements.fields.pinned')"
          />

          <USwitch
            v-if="canEmail"
            v-model="state.email"
            :label="t('announcements.fields.email')"
          />
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="announcement ? t('common.save') : t('announcements.publish')"
            :loading="pending"
            :disabled="!ready"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
