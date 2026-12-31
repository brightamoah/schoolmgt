import { canWorkOffline } from "~/composables/useOffline";
import { SIGN_OUT_LATER } from "~/lib/device/person";

const HEALTH = "/api/health";
const CHECK_AGAIN_MS = 5000;

/**
 * Connects the app to this device:
 * - notices whether the server can be reached, from every request;
 * - keeps the answers offline pages need and gives them back when there is no connection;
 * - shows what the server does not have yet;
 * - sends waiting changes when the connection returns.
 */
export default defineNuxtPlugin(async (nuxtApp) => {
  const offline = useOffline();
  const { user, clear } = useUserSession();
  const send = window.fetch.bind(window);

  /** The server names a blocked account in a cookie, on whatever answer notices it first. */
  async function removeBlocked() {
    const blocked = new RegExp(`(?:^|; )${BLOCKED_COOKIE}=([\\w-]+)`).exec(document.cookie)?.[1];
    if (!blocked) return;
    document.cookie = `${BLOCKED_COOKIE}=; path=/; max-age=0`;
    await offline.removePerson(blocked);
  }
  void removeBlocked();

  let checkedAt = 0;
  /** One part of the server failing is not the same as no connection, so that is asked separately. */
  function checkSoon() {
    if (Date.now() - checkedAt < CHECK_AGAIN_MS) return;
    checkedAt = Date.now();
    void offline.checkConnection();
  }

  window.fetch = async (input, init) => {
    const request = input instanceof Request
      ? input
      : undefined;
    const url = new URL(request?.url ?? String(input), location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith("/api/")) return send(input, init);

    const reads = (init?.method ?? request?.method ?? "GET").toUpperCase() === "GET";
    const live = new Headers(init?.headers ?? request?.headers).has("x-athena-live");
    const fromDevice = async () => {
      const answer = reads && !live
        ? await offline.findAnswer(url)
        : undefined;
      return answer === undefined
        ? null
        : Response.json(answer);
    };

    const unsent = reads && !live
      ? await offline.findUnsent(url)
      : undefined;
    if (unsent) return Response.json(unsent);

    // Also when the server runs on this computer: its database is still somewhere else.
    if (!navigator.onLine) {
      offline.online.value = false;
      const answer = await fromDevice();
      if (answer) return answer;
      throw new TypeError("No internet connection");
    }

    let response: Response;
    try {
      response = await send(input, init);
    }
    catch (error) {
      if ((error as Error).name === "AbortError") throw error;
      offline.online.value = false;
      const answer = await fromDevice();
      if (answer) return answer;
      throw error;
    }

    // The portal answered, but what is behind it did not.
    if (response.status >= 502) {
      if (url.pathname === HEALTH) offline.online.value = false;
      else checkSoon();
      return await fromDevice() ?? response;
    }
    offline.online.value = true;
    void removeBlocked();
    if (reads && response.ok) {
      void response.clone().json().then(answer => offline.keepAnswer(url, answer), () => undefined);
    }
    return response;
  };

  if (localStorage.getItem(SIGN_OUT_LATER)) {
    try {
      await $fetch("/api/auth/logout", { method: "POST" });
      await clear();
    }
    catch (error) {
      // Refused means there is no session left to end; no answer means it has to be tried again.
      const { status } = error as { status?: number };
      if (!status || status >= 502) useUserSession().session.value = null;
    }
    if (offline.online.value) {
      localStorage.removeItem(SIGN_OUT_LATER);
      if (nuxtApp.payload.serverRendered && user.value === null) location.reload();
    }
  }

  // Not before the page is ready: it has to start with exactly what the server rendered.
  onNuxtReady(() => {
    void offline.removeCleared();
    watch(user, (person, before) => {
      if (!person) {
        if (before) offline.lock();
        return;
      }
      if (canWorkOffline(person) && !offline.openedOffline.value) {
        void offline.start(person);
        void prepareAppFiles();
      }
    }, { immediate: true });
  });

  // The files of the page may be more than the browser lists by default (`utils/appFiles.ts`).
  performance.setResourceTimingBufferSize(2000);
  window.addEventListener("online", () => {
    void offline.removeCleared();
    void offline.send();
    if (canWorkOffline(user.value)) void prepareAppFiles();
  });
  window.addEventListener("offline", () => {
    offline.online.value = false;
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void offline.send();
  });
});
