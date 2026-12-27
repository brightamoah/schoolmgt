<script lang="ts" setup>
import type { Announcement, AnnouncementAudience, ClassGroup, EducationLevel } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { announcementAudienceSchema } from "@athena/contracts";

const { institutionId, today, announcement = null } = defineProps<{
  institutionId: string;
  today: string;
  announcement?: Announcement | null;
}>();
/** `email` says that guardians should be emailed now. */
const emit = defineEmits<{ saved: [announcement: Announcement, email: boolean] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const terms = useAcademicTerms();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();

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
function defaults(): State {
  return {
    title: announcement?.title ?? "",
    body: announcement?.body ?? "",
    audience: announcement?.audience ?? "everyone",
    target: announcement?.class_group_id
      ? `class:${announcement.class_group_id}`
      : announcement?.level_id
        ? `level:${announcement.level_id}`
        : WHOLE_SCHOOL,
    expiresOn: announcement?.expires_on ?? "",
    pinned: announcement?.pinned ?? false,
    email: false,
  };
}
const state = reactive<State>(defaults());
watch(open, (value) => {
  if (value) Object.assign(state, defaults());
});

const query = {
  institution_id: computed(() => institutionId),
};
const { data: levelData } = useFetch<{ data: EducationLevel[] }>("/api/academics/levels", {
  method: "GET",
  key: () => `announcement-levels-${institutionId}`,
  query,
  lazy: true,
});
const { data: classData } = useFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
  method: "GET",
  key: () => `announcement-classes-${institutionId}`,
  query,
  lazy: true,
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
const canEmail = computed<boolean>(() => !announcement && state.audience !== "staff");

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
  const result = await run(() => (announcement
    ? $fetch<{ data: Announcement }>(`/api/announcements/${announcement.id}`, { method: "PUT", body })
    : $fetch<{ data: Announcement }>("/api/announcements", { method: "POST", body })));
  if (!result) return;
  open.value = false;
  emit("saved", result.data, canEmail.value && state.email);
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
