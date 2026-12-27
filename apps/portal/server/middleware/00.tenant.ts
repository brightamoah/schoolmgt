import { defineHandler } from "nuxt/server";

/** Resolves the school for every page and API request (see `resolveAddress`). */
export default defineHandler(async (event) => {
  const { pathname, searchParams } = event.url;
  if (isPublicAssetPath(pathname)) return;
  if (pathname.startsWith("/api/")) return resolveAddress(event);

  try {
    await resolveAddress(event);

    const tid = searchParams.get("tid")?.trim().slice(0, 500);
    if (tid && event.context.systemAddress && event.req.method === "GET") return await schoolRedirect(event, tid);
  }
  catch (error) {
    // An error thrown here reaches the browser as JSON, so the page itself shows it (`plugins/addressError`).
    const { status, statusText, message } = error as { status?: number; statusText?: string; message?: string };
    event.context.addressError = { status: status ?? 500, statusText: statusText ?? "SERVICE_ERROR", message: message ?? "" };
  }
});
