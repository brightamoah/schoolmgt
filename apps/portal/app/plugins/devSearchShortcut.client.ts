/**
 * Development only: Nuxt DevTools also listens to Ctrl+K and has no option to turn that off, so the
 * page search takes the key first. DevTools itself still opens with Shift+Alt+D.
 */
export default defineNuxtPlugin({
  enforce: "pre",
  setup(nuxtApp) {
    if (!import.meta.dev) return;

    window.addEventListener("keydown", (event) => {
      // Browser autofill sends "keydown" events without a key.
      if (event.key?.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      void nuxtApp.hooks.callHook("dashboard:search:toggle");
    }, { capture: true });
  },
});
