<script lang="ts" setup>
// Custom scroll-to-top floating control; Nuxt UI has no built-in back-to-top component (wraps UButton).
const { t } = useI18n();

const visible = ref<boolean>(false);

function updateVisibility() {
  visible.value = window.scrollY > 320;
}

function scrollToTop() {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({
    top: 0,
    behavior: reduced ? "auto" : "smooth",
  });
}

onMounted(() => {
  updateVisibility();
  window.addEventListener("scroll", updateVisibility, { passive: true });
});

onBeforeUnmount(() => {
  window.removeEventListener("scroll", updateVisibility);
});
</script>

<template>
  <Transition
    enter-active-class="transition-[opacity,transform] duration-200 ease-[var(--ease-out-expo)]"
    leave-active-class="transition-[opacity,transform] duration-150 ease-in"
    enter-from-class="translate-y-2 opacity-0"
    leave-to-class="translate-y-2 opacity-0"
  >
    <UButton
      v-show="visible"
      icon="i-lucide-arrow-up"
      :aria-label="t('common.backToTop')"
      color="neutral"
      variant="outline"
      size="lg"
      class="fixed right-5 bottom-6 z-40 rounded-full bg-default/95 shadow-raised backdrop-blur-sm transition-transform hover:-translate-y-0.5 sm:right-8 sm:bottom-8"
      @click="scrollToTop"
    />
  </Transition>
</template>
