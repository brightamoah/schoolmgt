<script lang="ts" setup>
import type { AvatarProps } from "@nuxt/ui";

/** A learner's photo, or their initials. The photo's address only works for people allowed to see it. */
const { learnerId, name, version = null, size = "sm", family = false, preview = null } = defineProps<{
  learnerId: string;
  name: string;
  /** `photo_version` of the learner. */
  version?: string | null;
  size?: AvatarProps["size"];
  /** Use the address for guardians and learners instead of the one for staff. */
  family?: boolean;
  /** A picture that was just chosen and is not saved yet. */
  preview?: string | null;
}>();

const src = computed<string | undefined>(() =>
  preview ?? (version
    ? `/api/${family ? "family/learners" : "learners"}/${learnerId}/photo?v=${version}`
    : undefined));
</script>

<template>
  <!-- A plain image: @nuxt/image would fetch the photo itself, without this person's session. -->
  <UAvatar
    :as="{ img: 'img' }"
    :src="src"
    :text="generateInitials(name)"
    :alt="name"
    :size="size"
    :style="{ backgroundColor: generateColor(learnerId) }"
    :ui="{
      fallback: 'text-ink-highlighted',
    }"
    loading="lazy"
  />
</template>
