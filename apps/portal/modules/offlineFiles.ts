import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { defineNuxtModule } from "nuxt/kit";

/** Where the code of the pages in `app/utils/appFiles.ts` starts. Everything it imports is added. */
const STARTS = [
  /^(?:app\/)?pages\/attendance\.vue$/,
  /^(?:app\/)?pages\/attendance\/(?:index|register|reports)\.vue$/,
  /^(?:app\/)?pages\/assessment\.vue$/,
  /^(?:app\/)?pages\/assessment\/(?:index|results|\[id\])\.vue$/,
  /^(?:app\/)?pages\/schedule\.vue$/,
  /^(?:app\/)?pages\/schedule\/(?:index|timetable|day|activities)\.vue$/,
  /^(?:app\/)?pages\/learners\/(?:index|\[id\])\.vue$/,
  /^(?:app\/)?pages\/academics\.vue$/,
  /^(?:app\/)?pages\/academics\/(?:index|classes|levels|programmes|subjects|houses|teachers)\.vue$/,
  /^(?:app\/)?pages\/fees\.vue$/,
  /^(?:app\/)?pages\/fees\/(?:index|structures|payments|receipt)\.vue$/,
  /^(?:app\/)?pages\/(?:announcements|organisation|dashboard|family|requests)\.vue$/,
  /^(?:app\/)?pages\/settings\.vue$/,
  /^(?:app\/)?pages\/settings\/offline\.vue$/,
  /^(?:app\/)?pages\/auth\/offline\.vue$/,
  /^(?:app\/)?layouts\/(?:dashboard|auth)\.vue$/,
  /^(?:app\/)?lib\/device\/indexedDbStore\.ts$/,
  /^(?:app\/)?lib\/pdf\/index\.ts$/,
];

/** Loaded only when something goes wrong, which is likelier without internet. */
const ALSO = /^(?:app\/)?error\.vue$/;

type Chunk = { file: string; isEntry?: boolean; imports?: string[]; css?: string[]; assets?: string[] };

/** Writes `offline-files.json`: the files the service worker keeps so those pages open without internet. */
export default defineNuxtModule({
  meta: { name: "offline-files" },
  setup(_options, nuxt) {
    if (nuxt.options.dev) return;
    const directory = join(nuxt.options.buildDir, "offline");

    nuxt.hook("nitro:config", async (config) => {
      await mkdir(directory, { recursive: true });
      config.publicAssets ??= [];
      config.publicAssets.push({ dir: directory, baseURL: "/", maxAge: 0 });
    });

    nuxt.hook("build:manifest", async (manifest) => {
      const chunks = manifest as Record<string, Chunk>;
      const wanted = new Set<string>();
      const seen = new Set<string>();
      const missing = STARTS.filter(start => !Object.keys(chunks).some(key => start.test(key)));
      if (missing.length > 0) throw new Error(`The build has no file for the offline pages ${missing.join(", ")}`);

      const visit = (key: string) => {
        const chunk = chunks[key];
        if (!chunk || seen.has(key)) return;
        seen.add(key);
        for (const file of [
          chunk.file,
          ...chunk.css ?? [],
        ]) wanted.add(file);
        // Other alphabets and older font formats load when they are needed.
        for (const file of chunk.assets ?? []) {
          const inPdf = /lib\/pdf\//.test(key) && file.endsWith(".woff");
          if (inPdf || (/latin-(?:\d+|wght)-normal.*\.woff2$/.test(file) && !file.includes("-ext-"))) wanted.add(file);
        }
        chunk.imports?.forEach(visit);
      };
      for (const [key, chunk] of Object.entries(chunks)) {
        if (chunk.isEntry || ALSO.test(key) || STARTS.some(start => start.test(key))) visit(key);
      }

      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, "offline-files.json"), JSON.stringify({
        version: nuxt.options.buildId,
        files: [...wanted].map(file => `/_nuxt/${file.replace(/^\/?(?:_nuxt\/)?/, "")}`),
      }));
    });
  },
});
