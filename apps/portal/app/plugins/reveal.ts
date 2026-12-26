import type { RevealBinding, RevealDirection } from "~/types/directives";

const observers = new WeakMap<HTMLElement, IntersectionObserver>();

function parseBinding(value: RevealBinding): { delay: number; direction: RevealDirection } {
  if (typeof value === "number") {
    return {
      delay: value,
      direction: "up",
    };
  }

  return {
    delay: value?.delay ?? 0,
    direction: value?.direction ?? "up",
  };
}

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.vueApp.directive<HTMLElement, RevealBinding>("reveal", {
    getSSRProps() {
      return {};
    },

    mounted(el, binding) {
      const { delay, direction } = parseBinding(binding.value);
      el.style.setProperty("--reveal-delay", `${delay}ms`);
      el.dataset.revealDirection = direction;

      if (
        typeof window === "undefined"
        || typeof IntersectionObserver === "undefined"
        || window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        el.dataset.reveal = "visible";
        return;
      }

      el.dataset.reveal = "hidden";

      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              el.dataset.reveal = "visible";
              observer.unobserve(el);
              observer.disconnect();
              observers.delete(el);
            }
          }
        },
        {
          threshold: 0.12,
          rootMargin: "0px 0px -36px 0px",
        },
      );

      observer.observe(el);
      observers.set(el, observer);
    },

    beforeUnmount(el) {
      const observer = observers.get(el);
      if (observer) {
        observer.disconnect();
        observers.delete(el);
      }
    },
  });
});
