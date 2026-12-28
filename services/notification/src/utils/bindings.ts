import type { MailJob } from "@athena/contracts";
import type { Queue } from "@cloudflare/workers-types";
import type { H3Event } from "nitro/h3";

type Bindings = {
  HYPERDRIVE?: { connectionString?: string };
  /** Carries the ids of emails to deliver. Missing in development. */
  MAIL_QUEUE?: Queue<MailJob>;
};

/** The Worker's Cloudflare bindings. Empty when the service runs outside Workers. */
export function getBindings(event: H3Event): Bindings {
  return (event.req.runtime?.cloudflare?.env ?? {}) as Bindings;
}
