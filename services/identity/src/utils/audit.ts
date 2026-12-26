import type { AuditAction, AuditEvent } from "@athena/contracts";
import type { AuditEventRow, Database, DbClient } from "@athena/database";
import type { H3Event } from "nitro/h3";
import { addDays, auditArea } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { findSubjectLabels, insertAuditEvent } from "../queries/audit/events";
import { getClientContext } from "./requestContext";

type AuditInput = {
  tenantId: string;
  action: AuditAction;
  actor?: { id: string; name: string } | null;
  subjectId?: string | null;
  subjectLabel?: string | null;
};

/** Records an event inside the tenant transaction, so it stands or falls with the change. */
export async function recordAudit(event: H3Event, tx: DbClient, input: AuditInput) {
  await insertAuditEvent(tx, {
    tenantId: input.tenantId,
    actorUserId: input.actor?.id ?? null,
    actorName: input.actor?.name ?? null,
    area: auditArea(input.action),
    action: input.action,
    subjectId: input.subjectId ?? null,
    subjectLabel: input.subjectLabel ?? null,
    ip: getClientContext(event).ip ?? null,
  });
}

/** For refused sign-ins: a problem with the log must not change the answer the person gets. */
export async function recordRefusal(event: H3Event, db: Database, input: AuditInput) {
  try {
    await withTenant(db, input.tenantId, tx => recordAudit(event, tx, input));
  }
  catch (error) {
    console.error("[identity] audit event could not be stored", error);
  }
}

/** Rows for the page or a file, with the last known name filled in where an event has none. */
export async function toAuditEvents(tx: DbClient, tenantId: string, rows: AuditEventRow[]): Promise<AuditEvent[]> {
  const nameless = new Set(rows.flatMap(row => (row.subjectId && !row.subjectLabel
    ? [row.subjectId]
    : [])));
  const labels = await findSubjectLabels(tx, tenantId, [...nameless]);
  return rows.map(row => toAuditEvent(row, labels.get(row.subjectId ?? "") ?? null));
}

function toAuditEvent(row: AuditEventRow, knownLabel: string | null): AuditEvent {
  return {
    id: row.id,
    actor_user_id: row.actorUserId,
    actor_name: row.actorName,
    area: row.area,
    action: row.action,
    subject_id: row.subjectId,
    subject_label: row.subjectLabel ?? knownLabel,
    ip: row.ip,
    created_at: row.createdAt.toISOString(),
  };
}

/** The instant a day begins in a time zone. */
export function startOfDay(isoDate: string, timeZone: string): Date {
  const utc = Date.parse(`${isoDate}T00:00:00Z`);
  const format = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const offsetAt = (instant: number) => {
    const part = Object.fromEntries(format.formatToParts(new Date(instant)).map(item => [item.type, item.value]));
    return Date.parse(`${part["year"]}-${part["month"]}-${part["day"]}T${part["hour"]}:${part["minute"]}:${part["second"]}Z`) - instant;
  };
  // Twice, because the offset may change between the guess and the answer (daylight saving).
  return new Date(utc - offsetAt(utc - offsetAt(utc)));
}

/** Dates as people pick them (both included) to the instants the query compares. */
export function auditRange(query: { from?: string | undefined; to?: string | undefined; time_zone: string }) {
  return {
    from: query.from
      ? startOfDay(query.from, query.time_zone)
      : undefined,
    before: query.to
      ? startOfDay(addDays(query.to, 1), query.time_zone)
      : undefined,
  };
}
