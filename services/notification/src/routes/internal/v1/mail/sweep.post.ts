import type { QueuedMessage } from "../../../../utils/deliveryRules";
import { withMailWorker } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { deleteOldMail, listOverdueMail, releaseStuckMail } from "../../../../queries/notification/mailMessages";
import { getDatabase } from "../../../../utils/db";
import { dispatchMail } from "../../../../utils/mailQueue";

defineRouteMeta({
  openAPI: {
    tags: ["mail"],
    summary: "Pick up emails the queue lost, and delete old ones",
    description: "Started by the Worker's schedule. The queue normally does all the work.",
    operationId: "sweepMail",
    responses: {
      200: { description: "Success" },
    },
  },
});

const MINUTE = 60_000;
const KEEP_DAYS = 30;
const LIMIT = 500;

export default defineHandler(async (event) => {
  const now = Date.now();
  const { overdue, deleted } = await withMailWorker(getDatabase(event), async (tx) => {
    await releaseStuckMail(tx, new Date(now - 15 * MINUTE));
    return {
      overdue: await listOverdueMail(tx, new Date(now - 10 * MINUTE), LIMIT),
      deleted: await deleteOldMail(tx, new Date(now - KEEP_DAYS * 24 * 60 * MINUTE)),
    };
  });

  const groups = new Map<string, QueuedMessage[]>();
  for (const { id, tenantId, template } of overdue) {
    groups.set(tenantId, [
      ...groups.get(tenantId) ?? [],
      { id, template },
    ]);
  }
  await dispatchMail(event, [...groups].map(([tenantId, messages]) => ({ tenantId, messages })));
  return {
    data: { queued: overdue.length, deleted },
  };
});
