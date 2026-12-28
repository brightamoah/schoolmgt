<script lang="ts" setup>
import type { ClassGroup, ClassRosterResponse, LearnerListItem, LearnerListResponse } from "@athena/contracts";

const { institutionId, classGroup } = defineProps<{
  institutionId: string;
  classGroup: ClassGroup;
}>();

const emit = defineEmits<{
  changed: [];
}>();

const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const localePath = useLocalePath();
const terms = useAcademicTerms();
const { can } = usePermissions();
const { showResult } = useServerToast();

const canManage = computed<boolean>(() => can("learners.manage"));
const picking = ref<boolean>(false);
const search = ref<string>("");
const debouncedSearch = ref<string>("");
const selected = ref<string[]>([]);
const overrideCapacity = ref<boolean>(false);
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
const fullClass = ref<boolean>(false);
let searchTimer: ReturnType<typeof setTimeout> | undefined;

watch(search, (value) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    debouncedSearch.value = value;
  }, 300);
});
onBeforeUnmount(() => clearTimeout(searchTimer));

const { data, status, error, refresh } = useFetch<ClassRosterResponse>("/api/learners/roster", {
  method: "GET",
  key: () => `class-roster-${classGroup.id}`,
  query: {
    institution_id: computed(() => institutionId),
    class_group_id: computed(() => classGroup.id),
  },
  lazy: true,
  immediate: false,
  watch: false,
  getCachedData: getCachedFetchData,
});

const candidates = useFetch<LearnerListResponse>("/api/learners", {
  method: "GET",
  key: () => `roster-candidates-${classGroup.id}-${debouncedSearch.value.trim()}`,
  query: {
    institution_id: computed(() => institutionId),
    status: "active",
    not_enrolled_in_year_id: computed(() => classGroup.academic_year_id),
    search: computed(() => debouncedSearch.value.trim() || undefined),
    page_size: 50,
  },
  lazy: true,
  immediate: false,
  getCachedData: getCachedFetchData,
});

watch(open, (value) => {
  if (!value) return;
  picking.value = false;
  selected.value = [];
  errorMessage.value = "";
  void refresh();
}, { immediate: true });

const roster = computed(() => data.value?.data);
const learners = computed(() => roster.value?.learners ?? []);
const loading = computed<boolean>(() => status.value === "pending" && !data.value);
const capacity = computed<number | null>(() => roster.value?.capacity ?? classGroup.capacity);
const yearClosed = computed<boolean>(() => roster.value?.year_closed ?? false);
const available = computed<LearnerListItem[]>(() => candidates.data.value?.data ?? []);

const countLabel = computed<string>(() =>
  capacity.value
    ? t("learners.roster.countOf", { count: learners.value.length, capacity: capacity.value })
    : t("learners.roster.count", { count: learners.value.length }, learners.value.length));

const fill = computed<number>(() =>
  capacity.value
    ? Math.min(100, Math.round((learners.value.length / capacity.value) * 100))
    : 0);

function startPicking() {
  picking.value = true;
  selected.value = [];
  overrideCapacity.value = false;
  fullClass.value = false;
  errorMessage.value = "";
  void candidates.refresh();
}

function toggle(id: string, value: boolean | "indeterminate") {
  selected.value = value === true
    ? [...selected.value, id]
    : selected.value.filter(item => item !== id);
}

async function enrol() {
  pending.value = true;
  errorMessage.value = "";
  try {
    const result = await $fetch<ClassRosterResponse>("/api/learners/enrol", {
      method: "POST",
      body: {
        institution_id: institutionId,
        class_group_id: classGroup.id,
        learner_ids: selected.value,
        override_capacity: overrideCapacity.value,
      },
    });
    data.value = result;
    showResult(result);
    picking.value = false;
    selected.value = [];
    emit("changed");
  }
  catch (caught) {
    const code = (caught as { data?: { statusText?: unknown } })?.data?.statusText;
    fullClass.value = code === "CLASS_FULL";
    errorMessage.value = messageFromError(caught, t("learners.saveError"));
  }
  finally {
    pending.value = false;
  }
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="t('learners.roster.title', { name: classGroup.name })"
    :description="countLabel"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <div
        v-auto-animate
        class="space-y-5"
      >
        <UProgress
          v-if="capacity && !loading"
          key="fill"
          :model-value="fill"
          :color="fill >= 100 ? 'warning' : 'primary'"
          size="sm"
        />

        <UAlert
          v-if="yearClosed"
          key="closed"
          color="neutral"
          variant="subtle"
          icon="i-lucide-lock"
          :title="t('learners.roster.yearClosed')"
        />

        <div
          v-if="loading"
          key="loading"
          class="space-y-3"
        >
          <USkeleton
            v-for="row in 5"
            :key="row"
            class="h-10 w-full"
          />
        </div>

        <AppLoadError
          v-else-if="error"
          key="error"
          :title="t('learners.loadError')"
          :error="error"
          @retry="refresh()"
        />

        <section
          v-else-if="picking"
          key="picker"
          class="space-y-4"
        >
          <UInput
            v-model="search"
            icon="i-lucide-search"
            :placeholder="t('learners.search')"
            :aria-label="t('learners.search')"
            class="w-full"
          />

          <AppEmpty
            v-if="candidates.status.value !== 'pending' && available.length === 0"
            size="sm"
            icon="i-lucide-user-check"
            :title="t('learners.roster.pickEmpty', { class: terms.class.toLowerCase() })"
            class="py-8"
          />

          <ul
            v-else
            class="divide-y divide-default rounded-md border border-default"
          >
            <li
              v-for="learner in available"
              :key="learner.id"
              class="px-3 py-2.5"
            >
              <UCheckbox
                :model-value="selected.includes(learner.id)"
                :label="learnerFullName(learner)"
                :description="learner.admission_number"
                @update:model-value="value => toggle(learner.id, value)"
              />
            </li>
          </ul>

          <UAlert
            v-if="errorMessage"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="errorMessage"
          />

          <UCheckbox
            v-if="fullClass || overrideCapacity"
            v-model="overrideCapacity"
            :label="t('learners.form.overrideCapacity')"
          />
        </section>

        <AppEmpty
          v-else-if="learners.length === 0"
          key="empty"
          icon="i-lucide-users-round"
          :title="t('learners.roster.empty.title')"
          :description="t('learners.roster.empty.description')"
        />

        <ul
          v-else
          key="list"
          class="divide-y divide-default"
        >
          <li
            v-for="entry in learners"
            :key="entry.enrolment_id"
          >
            <NuxtLink
              :to="localePath(`/learners/${entry.learner_id}`)"
              class="-mx-2 flex items-center gap-3 rounded-md px-2 py-2.5 transition-colors hover:bg-elevated/60"
            >
              <LearnersAvatar
                :learner-id="entry.learner_id"
                :name="learnerFullName(entry)"
                :version="entry.photo_version"
              />

              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-medium text-highlighted">
                  {{ learnerDisplayName(entry) }}
                </p>

                <p class="truncate text-xs text-muted">
                  {{ entry.admission_number }}
                </p>
              </div>

              <UBadge
                v-if="entry.status !== 'active'"
                :label="t(`learners.statuses.${entry.status}`)"
                :color="learnerStatusColor[entry.status]"
                variant="subtle"
                size="sm"
              />
            </NuxtLink>
          </li>
        </ul>
      </div>
    </template>

    <template
      v-if="canManage && !yearClosed && classGroup.status === 'active'"
      #footer
    >
      <div class="flex w-full justify-end gap-2">
        <template v-if="picking">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="picking = false"
          />

          <UButton
            :label="t('learners.roster.enrolSelected', { count: selected.length }, selected.length)"
            :disabled="selected.length === 0"
            :loading="pending"
            @click="enrol"
          />
        </template>

        <UButton
          v-else
          :label="t('learners.roster.enrol')"
          icon="i-lucide-user-plus"
          @click="startPicking"
        />
      </div>
    </template>
  </USlideover>
</template>
