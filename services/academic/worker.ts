import type { EmailAnnouncementJob } from "@athena/contracts";
import type { WorkflowEvent, WorkflowStep } from "cloudflare:workers";
import { WorkflowEntrypoint } from "cloudflare:workers";
import app from "./.output/server/index.mjs";

/**
 * The Worker Cloudflare runs: the built service, plus its workflow, which Nitro cannot export. The steps only
 * call the service's own internal routes, so all the work is in code that also runs in tests and in
 * development. Build the service before deploying.
 */
type Env = { NITRO_INTERNAL_SERVICE_TOKEN: string };
type Params = EmailAnnouncementJob & { announcement_id: string };

/** Emails an announcement to every guardian, in steps that are tried again after a fault. */
export class AnnouncementEmails extends WorkflowEntrypoint<Env, Params> {
  override async run(event: Readonly<WorkflowEvent<Params>>, step: WorkflowStep): Promise<void> {
    const { announcement_id: id, ...job } = event.payload;
    let after: string | null = null;
    let part = 1;
    do {
      const from = after;
      after = await step.do(`queue emails, part ${part++}`, {
        retries: { limit: 8, delay: "30 seconds", backoff: "exponential" },
        timeout: "2 minutes",
      }, async (): Promise<string | null> => {
        const response = await app.fetch(new Request(
          `https://academic.internal/internal/v1/communication/announcements/${id}/email/step`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-athena-internal-token": this.env.NITRO_INTERNAL_SERVICE_TOKEN,
            },
            body: JSON.stringify({ ...job, after: from }),
          },
        ), this.env, this.ctx);
        // Deleted in the meantime: nothing left to send.
        if (response.status === 404) return null;
        if (!response.ok) throw new Error(`The step answered ${response.status}`);
        const { data } = await response.json() as { data: { next: string | null } };
        return data.next;
      });
    } while (after);
  }
}

export default app;
