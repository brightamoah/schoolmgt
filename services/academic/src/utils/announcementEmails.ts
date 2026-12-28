import type { EmailAnnouncementJob, QueueMailRequest } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { H3Event } from "nitro/h3";
import { MAIL_QUEUE_LIMIT, queueMailResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { postToService } from "@athena/platform";
import { useRuntimeConfig } from "nitro/runtime-config";
import {
  claimAnnouncementEmail,
  findAnnouncement,
  listAudienceGuardians,
  releaseAnnouncementEmail,
} from "../queries/communication/announcements";
import { getBindings } from "./bindings";
import { getDatabase } from "./db";
import { announcementErrors } from "./errors";

async function requireAnnouncement(db: DbClient, tenantId: string, institutionId: string, id: string) {
  const row = await findAnnouncement(db, tenantId, id);
  if (!row || row.institutionId !== institutionId) throw announcementErrors.notFound();
  if (row.audience === "staff") throw announcementErrors.staffOnly();
  return row;
}

/** Each address once, in alphabetical order, so a step can continue after the last one. */
async function listRecipients(
  db: DbClient,
  tenantId: string,
  row: Awaited<ReturnType<typeof requireAnnouncement>>,
): Promise<{ email: string; name: string }[]> {
  const people = new Map<string, string>();
  for (const { learner } of await listAudienceGuardians(db, tenantId, row)) {
    for (const { guardian } of learner.guardianLinks) {
      const email = guardian.email?.toLowerCase();
      if (email) people.set(email, `${guardian.firstName} ${guardian.lastName}`);
    }
  }
  return [...people]
    .map(([email, name]) => ({ email, name }))
    .sort((a, b) => a.email < b.email
      ? -1
      : 1);
}

/** Starts emailing in the background. An announcement is emailed once, however often this is called. */
export async function startAnnouncementEmails(event: H3Event, id: string, job: EmailAnnouncementJob) {
  const { tenant_id: tenantId } = job;
  const db = getDatabase(event);
  const { title, recipients } = await withTenant(db, tenantId, async (tx) => {
    const row = await requireAnnouncement(tx, tenantId, job.institution_id, id);
    const { length } = await listRecipients(tx, tenantId, row);
    if (length > 0 && !await claimAnnouncementEmail(tx, tenantId, id)) throw announcementErrors.alreadyEmailed();
    return { title: row.title, recipients: length };
  });
  if (recipients === 0) return { title, recipients };

  const workflow = getBindings(event).ANNOUNCEMENT_EMAILS;
  if (workflow) {
    try {
      await workflow.create({
        id,
        params: { ...job, announcement_id: id },
      });
    }
    catch (error) {
      console.error("[academic] the announcement workflow did not start", error);
      await withTenant(db, tenantId, tx => releaseAnnouncementEmail(tx, tenantId, id));
      throw announcementErrors.emailNotStarted();
    }
  }
  else {
    void event.req.waitUntil?.(runHere(event, id, job));
  }
  return { title, recipients };
}

/** Development has no workflows, so the steps follow each other in this process. */
async function runHere(event: H3Event, id: string, job: EmailAnnouncementJob): Promise<void> {
  try {
    let after: string | null = null;
    do after = await queueAnnouncementStep(event, id, job, after);
    while (after);
  }
  catch (error) {
    console.error("[academic] an announcement was not emailed to everyone", error);
  }
}

/** Queues the emails of the next guardians. Returns where to continue, or null after the last one. */
export async function queueAnnouncementStep(
  event: H3Event,
  id: string,
  job: EmailAnnouncementJob,
  after: string | null,
): Promise<string | null> {
  const { tenant_id: tenantId } = job;
  const { row, recipients } = await withTenant(getDatabase(event), tenantId, async (tx) => {
    const row = await requireAnnouncement(tx, tenantId, job.institution_id, id);
    return { row, recipients: await listRecipients(tx, tenantId, row) };
  });
  const waiting = recipients.filter(({ email }) => after === null || email > after);
  const batch = waiting.slice(0, MAIL_QUEUE_LIMIT);
  if (batch.length === 0) return null;

  const config = useRuntimeConfig();
  const body: QueueMailRequest = {
    tenant_id: tenantId,
    batch_id: id,
    messages: batch.map(({ email, name }) => ({
      to: email,
      template: "notice",
      // A step that runs again after a fault must not email the same people twice.
      dedupe_key: `announcement:${id}:${email}`,
      data: {
        tenant_name: job.tenant_name,
        name,
        subject: row.title,
        heading: row.title,
        message: row.body,
        action_label: "Open the family page",
        action_url: `${job.app_url}/family`,
      },
    })),
  };
  queueMailResponseSchema.parse(await postToService({
    binding: getBindings(event).NOTIFICATION,
    baseUrl: String(config["notificationServiceUrl"] ?? ""),
    token: String(config["internalServiceToken"] ?? ""),
    path: "/internal/v1/mail/queue",
    body,
  }));
  return waiting.length > batch.length
    ? batch.at(-1)!.email
    : null;
}
