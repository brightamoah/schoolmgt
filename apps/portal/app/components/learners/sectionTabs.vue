<script lang="ts" setup>
/** The tabs above every learners page, except one learner's own page. */
const { t } = useI18n();
const { learnersLinks } = usePortalNavigation();
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-4 print:hidden">
    <AppPageTabs
      :items="learnersLinks"
      :label="t('nav.learners')"
    />

    <AcademicsSchoolSwitcher />
  </div>
</template>
