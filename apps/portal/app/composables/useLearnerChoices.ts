import type { LearnerListItem, LearnerListResponse } from "@athena/contracts";
import type { AvatarProps } from "@nuxt/ui";
import type { MaybeRefOrGetter } from "vue";

export interface LearnerChoice {
  label: string;
  value: string;
  avatar: AvatarProps;
}

/**
 * Learners for a select menu. They are loaded once, kept for the next menu and searched in the browser.
 * Only a school with more than 2,000 learners asks the server while somebody searches.
 */
export function useLearnerChoices(options: {
  institutionId: () => string;
  status?: "active";
  /** False while the menu is not shown, so nothing is loaded for it. */
  ready?: MaybeRefOrGetter<boolean>;
}) {
  // The same name and filters as the Learners page, so both use the same rows.
  const { rows, search, sorting, loading, updating, refresh } = usePagedList<LearnerListResponse>("/api/learners", {
    name: "learners",
    filters: () => ({
      institution_id: options.institutionId(),
      ...(options.status && { status: options.status }),
    }),
    searchIn: learner => [
      learner.first_name,
      learner.middle_name,
      learner.last_name,
      learner.preferred_name,
      learner.admission_number,
    ],
    id: learner => learner.id,
    ready: options.ready,
  });
  // A sorted list is loaded whole instead of page by page, which is what a menu needs.
  sorting.value = [
    { id: "name", desc: false },
  ];

  const items = computed<LearnerChoice[]>(() => rows.value.map((learner: LearnerListItem) => ({
    label: `${learnerFullName(learner)} · ${learner.admission_number}`,
    value: learner.id,
    avatar: personAvatar(learner.id, learnerFullName(learner), learnerPhotoUrl(learner.id, learner.photo_version)),
  })));

  return {
    items,
    search,
    refresh,
    loading: computed<boolean>(() => loading.value || updating.value),
  };
}
