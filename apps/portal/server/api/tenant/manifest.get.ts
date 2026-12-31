import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Tenant & Public"],
    summary: "Get school web app manifest",
  },
});

/** Lets browsers install the portal under the school's own name. */
export default defineHandler(async (event) => {
  const { name } = await resolveTenant(event);
  event.res.headers.set("content-type", "application/manifest+json");
  return JSON.stringify({
    id: "/",
    name,
    short_name: name.length > 12
      ? name.split(" ")[0]
      : name,
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#2F6B4F",
    icons: [
      {
        src: "/svgs/app-icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  });
});
