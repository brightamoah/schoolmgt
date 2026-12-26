import type { R2Bucket } from "@cloudflare/workers-types";
import type { H3Event } from "nitro/h3";

type Bindings = {
  HYPERDRIVE?: { connectionString?: string };
  /** Private bucket for school files. It has no public address. */
  FILES?: R2Bucket;
};

/** The Worker's Cloudflare bindings. Empty when the service runs outside Workers. */
export function getBindings(event: H3Event): Bindings {
  return (event.req.runtime?.cloudflare?.env ?? {}) as Bindings;
}
