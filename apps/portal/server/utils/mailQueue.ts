import type { QueueMailRequest } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { queueMailResponseSchema } from "@athena/contracts";

/** Hands emails to the queue of the notification service, which sends them and tries again after a fault. */
export async function queueMail(event: RequestEvent, body: QueueMailRequest): Promise<void> {
  await callService(
    event,
    "NOTIFICATION",
    "/internal/v1/mail/queue",
    { method: "POST", body },
    payload => queueMailResponseSchema.parse(payload),
  );
}
