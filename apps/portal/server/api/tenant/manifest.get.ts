import { defineHandler } from "nuxt/server";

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
    theme_color: "#ffffff",
    icons: [
      {
        src: "/svgs/app-icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  });
});
