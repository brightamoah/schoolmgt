import type { H3Event } from "nitro/h3";

type Bindings = {
  HYPERDRIVE?: { connectionString?: string };
  /** Service binding to the notification Worker. */
  NOTIFICATION?: unknown;
};

/** The Worker's Cloudflare bindings. Empty when the service runs outside Workers. */
export function getBindings(event: H3Event): Bindings {
  return (event.req.runtime?.cloudflare?.env ?? {}) as Bindings;
}
