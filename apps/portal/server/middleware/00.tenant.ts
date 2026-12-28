import { defineHandler } from "nuxt/server";

/** Resolves the school (or the owner console) for every page and API request (see `resolveAddress`). */
export default defineHandler(async (event) => {
  const { pathname, searchParams } = event.url;
  if (isPublicAssetPath(pathname)) return;
  // Kept for the API calls this page makes while it renders.
  getCloudflareEnv(event);
  if (pathname.startsWith("/api/")) {
    await resolveAddress(event);
    return guardConsole(event);
  }

  try {
    await resolveAddress(event);
    await guardConsole(event);
    if (event.context.console) return;

    const tid = searchParams.get("tid")?.trim().slice(0, 500);
    if (tid && event.context.systemAddress && event.req.method === "GET") return await schoolRedirect(event, tid);
  }
  catch (error) {
    // An error thrown here reaches the browser as JSON, so the page itself shows it (`plugins/addressError`).
    const { status, statusText, message } = error as { status?: number; statusText?: string; message?: string };
    event.context.addressError = { status: status ?? 500, statusText: statusText ?? "SERVICE_ERROR", message: message ?? "" };
  }
});
