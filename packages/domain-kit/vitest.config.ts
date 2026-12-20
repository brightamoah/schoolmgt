import { defineConfig } from "vitest/config";

export default defineConfig({
  // Per-package cache: a shared cache directory races when Turbo runs packages in parallel.
  cacheDir: "node_modules/.vitest",
  test: {
    include: ["test/**/*.test.ts"],
    passWithNoTests: true,
  },
});
