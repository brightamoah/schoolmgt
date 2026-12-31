import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["System"],
    summary: "Portal health check",
  },
});

export default defineHandler(() => {
  return {
    status: "ok",
    message: "School Management System is running",
  };
});
