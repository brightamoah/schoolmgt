import { createLocalBucket } from "@athena/platform/dev";
import { defineMiddleware } from "nitro";
import { useNitroHooks } from "nitro/app";
import { offerSockets } from "./sockets";

/**
 * Development only (see `$development` in nitro.config.ts): `pnpm dev` runs this service in Node, which
 * has no Cloudflare bindings. This adds the local file bucket and the connection to a mail server.
 */
offerSockets();

let files: ReturnType<typeof createLocalBucket> | undefined;

function getLocalFiles() {
  if (!files) {
    files = createLocalBucket();
    useNitroHooks().hook("close", files.close);
  }
  return files.bucket;
}

export default defineMiddleware((event) => {
  const { runtime } = event.req;
  const env = {
    FILES: getLocalFiles(),
  };
  if (runtime) runtime.cloudflare = { ...runtime.cloudflare, env } as unknown as NonNullable<typeof runtime.cloudflare>;
});
