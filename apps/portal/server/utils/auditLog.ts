import type { H3Event } from "nitro/h3";
import type { RequestEvent } from "nuxt/server";
import { auditActionKey, auditActionSchema, auditSkipped } from "@athena/contracts";

/** Reads that still belong in the log, because they take data out of the system. */
const RECORDED_READS = new Set([
  "audit_export_get",
  "fees_invoices_export_get",
  "learners_cards_get",
  "learners_export_get",
]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function uuid(value: unknown): string | null {
  return typeof value === "string" && UUID.test(value)
    ? value
    : null;
}

/**
 * Records a successful change in the audit log. It does not hold up the answer: a failure is logged
 * and never undoes what the person did.
 */
export function recordInAuditLog(event: RequestEvent, pattern: string, answer: unknown): void {
  const { method } = event.req;
  const key = auditActionKey(method, pattern);
  if (event.context.auditSkip || key in auditSkipped) return;
  if ((method === "GET" || method === "HEAD") && !RECORDED_READS.has(key)) return;

  const action = auditActionSchema.safeParse(key);
  if (!action.success) {
    console.error(`[portal] ${key} is missing from the audit actions`);
    return;
  }

  const actor = event.context.auditActor;
  const data = record(record(answer)["data"]);
  const params = event.context.params ?? {};
  const store = async () => {
    try {
      const tenant = await resolveTenant(event);
      await callService(
        event,
        "IDENTITY",
        "/internal/v1/audit",
        {
          method: "POST",
          forwardClient: true,
          body: {
            tenant_id: tenant.id,
            actor_user_id: actor?.id ?? null,
            actor_name: actor?.name.slice(0, 200) ?? null,
            action: action.data,
            subject_id: uuid(params["id"]) ?? uuid(params["user_id"]) ?? uuid(data["id"]),
            subject_label: event.context.auditLabel ?? answerLabel(answer),
          },
        },
        () => undefined,
      );
    }
    catch (error) {
      console.error(`[portal] audit event ${key} was not stored`, error);
    }
  };

  // `store` never rejects. On Workers, `waitUntil` keeps it running after the answer is sent.
  const pending = store();
  void (event as H3Event).req.waitUntil?.(pending);
}
