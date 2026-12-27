/**
 * The time a page is drawn with. The browser first draws with the server's time, so both write the
 * same words and Vue does not have to redraw them; after that it is simply now.
 */
export function useRenderTime(): number {
  const app = tryUseNuxtApp();
  if (!app || (import.meta.client && !app.isHydrating)) return Date.now();
  return useState<number>("render-time", () => Date.now()).value;
}
