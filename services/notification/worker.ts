import type { MailJob } from "@athena/contracts";
import type { ExecutionContext, MessageBatch, ScheduledController } from "@cloudflare/workers-types";
import app from "./.output/server/index.mjs";

/**
 * The Worker Cloudflare runs: the built service, plus its queue and schedule, which Nitro cannot export.
 * Both only call the service's own internal routes, so all the work is in code that also runs in tests and
 * in development. Build the service before deploying.
 */
type Env = { NITRO_INTERNAL_SERVICE_TOKEN: string };

const RETRY_SECONDS = 60;

async function post(path: string, body: unknown, env: Env, ctx: ExecutionContext): Promise<unknown> {
  const response = await app.fetch(new Request(`https://notification.internal/internal/v1/mail/${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-athena-internal-token": env.NITRO_INTERNAL_SERVICE_TOKEN,
    },
    body: JSON.stringify(body),
  }), env, ctx);
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response.json();
}

export default {
  fetch: app.fetch,

  async queue(batch: MessageBatch<MailJob>, env: Env, ctx: ExecutionContext): Promise<void> {
    for (const message of batch.messages) {
      try {
        const { data } = await post("deliver", message.body, env, ctx) as { data: { retry_in: number | null } };
        if (data.retry_in === null) message.ack();
        else message.retry({ delaySeconds: data.retry_in });
      }
      catch (error) {
        console.error("[notification] a queue message failed", error);
        message.retry({ delaySeconds: RETRY_SECONDS });
      }
    }
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    await post("sweep", {}, env, ctx);
  },
};
