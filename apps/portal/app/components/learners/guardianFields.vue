<script lang="ts" setup>
import type { GuardianMatch, GuardianMatchListResponse } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import type { GuardianDraft } from "~/utils/guardianDraft";
import { guardianRelationshipSchema } from "@athena/contracts";

const { country = null, allowLink = true } = defineProps<{
  /** The school's country (ISO alpha-2): how local phone numbers are read. */
  country?: string | null;
  /** Offer to link an existing guardian with the same phone (off when editing a linked guardian). */
  allowLink?: boolean;
}>();

const draft = defineModel<GuardianDraft>({ required: true });

const { t, locale } = useI18n();
const optionWords = useOptionWords();

const matches = ref<GuardianMatch[]>([]);
const checkedPhone = ref<string>("");

const relationshipItems = computed<SelectMenuItem[]>(() =>
  guardianRelationshipSchema.options.map(value => ({
    label: t(`learners.relationships.${value}`),
    value,
  })),
);

const flagKeys = [
  "isPrimary",
  "isEmergencyContact",
  "isFeePayer",
  "canPickUp",
  "livesWith",
] as const;

/** Looks for guardians with this phone once the number looks complete, so siblings share a record. */
async function lookUp() {
  const phone = draft.value.phone.trim();
  if (!allowLink || draft.value.guardianId || phone.replace(/\D/g, "").length < 9 || phone === checkedPhone.value) {
    return;
  }
  checkedPhone.value = phone;
  try {
    const result = await $fetch<GuardianMatchListResponse>("/api/learners/guardians/lookup", {
      query: { phone, phone_country: country ?? undefined },
    });
    matches.value = result.data;
  }
  catch {
    // An invalid number is reported by the server on save; the lookup is only a convenience.
    matches.value = [];
  }
}

function useMatch(match: GuardianMatch) {
  draft.value = {
    ...draft.value,
    guardianId: match.id,
    linkedName: [match.title, match.first_name, match.last_name].filter(Boolean).join(" "),
    title: match.title ?? "",
    firstName: match.first_name,
    lastName: match.last_name,
    phone: match.phone,
  };
  matches.value = [];
}

function unlink() {
  draft.value = { ...draft.value, guardianId: null, linkedName: null };
  checkedPhone.value = "";
}

function siblings(match: GuardianMatch): string {
  return match.learners.map(learner => learner.name).join(", ");
}
</script>

<template>
  <div
    v-auto-animate
    class="space-y-4"
  >
    <div
      v-if="draft.guardianId && draft.linkedName"
      key="linked"
      class="flex items-center justify-between gap-3 rounded-md border border-default px-4 py-3"
    >
      <div class="flex min-w-0 items-center gap-3">
        <UIcon
          name="i-lucide-link"
          class="size-4 shrink-0 text-primary"
        />

        <p class="truncate text-sm text-default">
          {{ t("learners.guardian.match.linked", { name: draft.linkedName }) }}
        </p>
      </div>

      <UButton
        :label="t('learners.guardian.match.unlink')"
        color="neutral"
        variant="link"
        size="sm"
        @click="unlink"
      />
    </div>

    <div
      v-else
      key="person"
      class="grid gap-4 sm:grid-cols-2"
    >
      <UFormField
        :label="t('learners.guardian.phone')"
        :hint="t('learners.guardian.phoneHint')"
        required
        class="sm:col-span-2"
      >
        <UInput
          v-model="draft.phone"
          :placeholder="t('placeholders.phone')"
          type="tel"
          autocomplete="tel"
          icon="i-lucide-phone"
          :maxlength="32"
          required
          class="w-full"
          @blur="lookUp"
        />
      </UFormField>

      <UAlert
        v-for="match in matches"
        :key="match.id"
        color="info"
        variant="subtle"
        icon="i-lucide-users"
        :title="t('learners.guardian.match.title')"
        :description="match.learners.length > 0
          ? t('learners.guardian.match.parentOf', { name: `${match.first_name} ${match.last_name}`, learners: siblings(match) })
          : t('learners.guardian.match.description', { name: `${match.first_name} ${match.last_name}` })"
        :actions="[{ label: t('learners.guardian.match.link'), color: 'info', variant: 'outline', onClick: () => useMatch(match) }]"
        class="sm:col-span-2"
      />

      <UFormField
        :label="t('learners.guardian.firstName')"
        required
      >
        <UInput
          v-model="draft.firstName"
          :placeholder="t('placeholders.guardianFirstName')"
          :maxlength="80"
          required
          class="w-full"
        />
      </UFormField>

      <UFormField
        :label="t('learners.guardian.lastName')"
        required
      >
        <UInput
          v-model="draft.lastName"
          :placeholder="t('placeholders.lastName')"
          :maxlength="80"
          required
          class="w-full"
        />
      </UFormField>

      <UFormField :label="t('learners.guardian.title')">
        <FormSuggestInput
          v-model="draft.title"
          :suggestions="optionWords('titles')"
          :placeholder="t('learners.guardian.titleHint')"
          :maxlength="20"
        />
      </UFormField>

      <UFormField :label="t('learners.guardian.altPhone')">
        <UInput
          v-model="draft.altPhone"
          :placeholder="t('placeholders.phone')"
          type="tel"
          :maxlength="32"
          class="w-full"
        />
      </UFormField>

      <UFormField :label="t('learners.guardian.email')">
        <UInput
          v-model="draft.email"
          :placeholder="t('placeholders.email')"
          type="email"
          autocomplete="email"
          :maxlength="254"
          class="w-full"
        />
      </UFormField>

      <UFormField :label="t('learners.guardian.occupation')">
        <UInput
          v-model="draft.occupation"
          :placeholder="t('placeholders.occupation')"
          :maxlength="80"
          class="w-full"
        />
      </UFormField>

      <UFormField
        :label="t('learners.guardian.address')"
        class="sm:col-span-2"
      >
        <UTextarea
          v-model="draft.address"
          :placeholder="t('placeholders.address')"
          :maxlength="240"
          :rows="2"
          autoresize
          class="w-full"
        />
      </UFormField>

      <UFormField :label="t('learners.guardian.preferredLanguage')">
        <FormSuggestInput
          v-model="draft.preferredLanguage"
          :suggestions="languageSuggestions(locale)"
          :placeholder="t('learners.guardian.preferredLanguageHint')"
          :maxlength="40"
        />
      </UFormField>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <UFormField
        :label="t('learners.guardian.relationship')"
        required
      >
        <USelectMenu
          v-model="draft.relationship"
          :placeholder="t('placeholders.choose')"
          :items="relationshipItems"
          value-key="value"
          class="w-full"
        />
      </UFormField>
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
      <UCheckbox
        v-for="flag in flagKeys"
        :key="flag"
        v-model="draft[flag]"
        :label="t(`learners.guardian.flags.${flag}`)"
      />
    </div>
  </div>
</template>
