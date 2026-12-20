import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/schema/index.ts",
  out: "./migrations",
  dialect: "postgresql",
  dbCredentials: {
    // `generate` does not connect; `migrate`, `studio` and `push` fail fast without a URL.
    url: process.env["DATABASE_URL"] ?? process.env["NITRO_DATABASE_URL"] ?? "",
  },
  verbose: true,
});
