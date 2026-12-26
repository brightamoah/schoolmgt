import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineNuxtModule } from "nuxt/kit";

type LegacyExternals = { inline?: (string | RegExp)[] };

/**
 * Keeps two false alarms out of the start-up log. Delete each part once its package is fixed:
 * - `@nuxtjs/i18n` 10.8 still sets Nitro v2's `externals.inline`, which Nitro v3 calls `noExternals`;
 * - in development Nitro adds `server/public` as an asset folder even when it does not exist.
 */
export default defineNuxtModule({
  meta: { name: "nitro-compat" },
  setup(_options, nuxt) {
    nuxt.hook("modules:done", () => {
      const nitro = nuxt.options.nitro as typeof nuxt.options.nitro & { externals?: LegacyExternals };
      const { externals } = nitro;
      if (!externals || Object.keys(externals).some(key => key !== "inline")) return;

      if (nitro.noExternals !== true) {
        nitro.noExternals = [
          ...(nitro.noExternals || []),
          ...(externals.inline ?? []),
        ];
      }
      delete nitro.externals;
    });

    nuxt.hook("nitro:init", (nitro) => {
      const unused = resolve(nuxt.options.rootDir, "server/public");
      if (existsSync(unused)) return;
      nitro.options.publicAssets = nitro.options.publicAssets.filter(({ dir }) => resolve(dir) !== unused);
    });
  },
});
