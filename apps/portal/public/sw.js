/**
 * Keeps the app's own files on the device, so it opens without internet. It never touches data: that is
 * encrypted in the device's database (`app/lib/device`). Plain JavaScript, because browsers load it as it is.
 */
const PREFIX = "athena-app-";
const DEVELOPMENT = `${PREFIX}development`;
/** An empty page that starts the app in the browser (`routeRules` in `nuxt.config.ts`). */
const SHELL = "/offline-app";
const FILES = "/offline-files.json";
const READY = "/offline-ready";
/** A connection this slow is treated as none, when the app is on the device. */
const PATIENCE_MS = 5000;
const AT_ONCE = 6;

globalThis.addEventListener("install", () => globalThis.skipWaiting());

globalThis.addEventListener("activate", (event) => {
  event.waitUntil(globalThis.clients.claim());
});

globalThis.addEventListener("message", (event) => {
  if (event.data?.type === "prepare-development") event.waitUntil(prepareDevelopment());
  if (event.data?.type === "prepare") event.waitUntil(prepare(event.data.files ?? []));
});

globalThis.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== globalThis.location.origin) return;

  if (request.mode === "navigate") {
    if (!url.pathname.startsWith("/api/")) event.respondWith(openPage(request));
    return;
  }
  // Their names change whenever their content does.
  if (/^\/(?:_nuxt|_fonts|_i18n)\//.test(url.pathname)) event.respondWith(openFile(request));
});

async function openPage(request) {
  const shell = await caches.match(SHELL);
  if (!shell) return fetch(request);
  if (!navigator.onLine) return shell;
  // `pnpm dev` compiles a page when it is opened, which takes as long as it takes.
  const developing = await caches.has(DEVELOPMENT);
  const controller = new AbortController();
  const timer = developing
    ? undefined
    : setTimeout(() => controller.abort(), PATIENCE_MS);
  try {
    const page = await fetch(request, { signal: controller.signal });
    // The portal answered, but its services or database did not.
    return page.status >= 502
      ? shell
      : page;
  }
  catch {
    return shell;
  }
  finally {
    clearTimeout(timer);
  }
}

async function openFile(request) {
  return await caches.match(request) ?? fetch(request);
}

async function removeOthers(current) {
  const names = await caches.keys();
  await Promise.all(names.filter(name => name.startsWith(PREFIX) && name !== current).map(name => caches.delete(name)));
}

/** The code comes from the development server, also without internet. */
async function prepareDevelopment() {
  const shell = await fetch(SHELL, { cache: "no-store" });
  if (!shell.ok) return;
  const cache = await caches.open(DEVELOPMENT);
  await cache.put(SHELL, shell);
  await cache.put(READY, new Response("ready"));
  await removeOthers(DEVELOPMENT);
}

/** Loads the files of the current version once, then removes those of older versions. */
async function prepare(loaded) {
  const answer = await fetch(FILES, { cache: "no-store" });
  if (!answer.ok) return;
  const { version, files } = await answer.json();
  const cache = await caches.open(PREFIX + version);
  const complete = Boolean(await cache.match(READY));

  const wanted = [
    ...new Set([
      ...(complete
        ? []
        : files),
      ...loaded,
    ]),
  ];
  let missing = false;
  const load = async () => {
    for (let file = wanted.pop(); file && !missing; file = wanted.pop()) {
      if (await cache.match(file)) continue;
      const response = await caches.match(file) ?? await fetch(file).catch(() => null);
      if (response?.ok) await cache.put(file, response);
      // What is loaded so far stays; the rest follows when the page asks again.
      else if (files.includes(file)) missing = true;
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, load));
  if (complete || missing) return;

  const shell = await fetch(SHELL, { cache: "no-store" });
  if (!shell.ok) return;
  await cache.put(SHELL, shell);
  await cache.put(READY, new Response("ready"));
  await removeOthers(PREFIX + version);
}
