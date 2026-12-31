<script lang="ts" setup>
/** The tabs above every learners page, except one learner's own page. */
const { t } = useI18n();
const { learnersLinks } = usePortalNavigation();
</script>

<template>
  <div class="print:hidden">
    <AppPageTabs
      :items="learnersLinks"
      :label="t('nav.learners')"
    />
  </div>
</template>
