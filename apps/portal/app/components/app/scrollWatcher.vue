<script lang="ts" setup>
/** Reports whether the scrolling element it is placed in has been scrolled away from the top. */
const scrolled = defineModel<boolean>("scrolled", { required: true });

/** Room that must be left to scroll, so that shrinking the logo cannot undo the scroll itself. */
const MIN_OVERFLOW = 96;

const marker = useTemplateRef<HTMLElement>("marker");
let area: HTMLElement | null = null;

function update() {
  if (!area) return;
  if (area.scrollTop <= 4) scrolled.value = false;
  else if (area.scrollTop > 16 && area.scrollHeight - area.clientHeight > MIN_OVERFLOW) scrolled.value = true;
}

onMounted(() => {
  area = marker.value?.parentElement ?? null;
  area?.addEventListener("scroll", update, { passive: true });
});

onBeforeUnmount(() => {
  area?.removeEventListener("scroll", update);
  scrolled.value = false;
});
</script>

<template>
  <span
    ref="marker"
    hidden
  />
</template>
