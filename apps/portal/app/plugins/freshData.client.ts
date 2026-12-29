/**
 * Keeps every page up to date after something is saved. It notices each successful change sent to our
 * own API, whichever page or component sent it, and `getCachedFetchData` then loads older data again.
 */
export default defineNuxtPlugin((nuxtApp) => {
  const send = window.fetch.bind(window);

  window.fetch = async (input, init) => {
    const response = await send(input, init);
    if (response.ok) {
      const request = input instanceof Request
        ? input
        : undefined;
      const url = new URL(request?.url ?? String(input), location.href);
      if (url.origin === location.origin && changesData(init?.method ?? request?.method ?? "GET", url.pathname)) {
        freshness.changed();
        updateRelated(nuxtApp as ReturnType<typeof useNuxtApp>, url.pathname);
      }
    }
    return response;
  };

  // The menu, the header and parent pages stay on screen between pages, so they are checked here.
  nuxtApp.hook("page:finish", () => {
    refreshInBackground(nuxtApp as ReturnType<typeof useNuxtApp>, freshness.outdatedKeys());
  });
});
