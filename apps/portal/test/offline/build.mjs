import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

/** Has its own folders, so it never disturbs `pnpm dev` or a build for Cloudflare. */
const PORTAL = fileURLToPath(new URL("../..", import.meta.url));
const ROOT = join(PORTAL, "../..");
const FOLDER = join(PORTAL, ".data/offline-test");
export const SERVER = join(FOLDER, "output/server/index.mjs");

const WATCHED = ["apps/portal", "packages"];

function newestSource() {
  const { stdout } = spawnSync("git", [
    "ls-files",
    "-co",
    "--exclude-standard",
    "--",
    ...WATCHED,
  ], { cwd: ROOT, encoding: "utf8", maxBuffer: 1e8 });
  return stdout.split("\n")
    .filter(file => file && !/\/(?:test|migrations)\/|\.md$/.test(file))
    .map(file => join(ROOT, file))
    .filter(existsSync)
    .reduce((newest, file) => Math.max(newest, statSync(file).mtimeMs), 0);
}

/** Builds the portal for Node, unless the last build already has every change. */
export async function build({ force = false } = {}) {
  if (!force && existsSync(SERVER) && statSync(SERVER).mtimeMs > newestSource()) return false;
  const { buildNuxt, loadNuxt } = await import("nuxt/kit");
  const nuxt = await loadNuxt({
    cwd: PORTAL,
    dev: false,
    overrides: {
      buildDir: join(FOLDER, "nuxt"),
      nitro: {
        preset: "node-server",
        output: {
          dir: join(FOLDER, "output"),
        },
      },
    },
  });
  await buildNuxt(nuxt);
  await nuxt.close();
  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await build({
    force: process.argv.includes("--force"),
  });
  process.exit(0);
}
