import { definePlugin } from "nitro";

/**
 * Sends the Content Security Policy with every page. While developing it only reports to the browser's
 * console, because Vite and the devtools add scripts of their own.
 */
export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook("render:html", (page, { event }) => {
    const nonce = createNonce();
    addNonce(page, nonce);
    event.res.headers.set(
      import.meta.dev
        ? "content-security-policy-report-only"
        : "content-security-policy",
      contentSecurityPolicy(nonce, { dev: import.meta.dev }),
    );
  });
});
