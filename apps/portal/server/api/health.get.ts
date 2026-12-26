import { defineHandler } from "nuxt/server";

export default defineHandler(() => {
  return {
    status: "ok",
    message: "School Management System is running",
  };
});
