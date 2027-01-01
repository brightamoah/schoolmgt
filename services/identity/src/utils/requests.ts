import type {
  ApproverKind,
  MembershipRole,
  RequestType as RequestTypeDto,
  RequestTypeInput,
  SavedRequest,
  SendRequest,
  StaffRequest,
} from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { RequestRow, RequestTypeRow, SchoolStaff } from "../queries/workflow/requests";
import { managersOf, mayDecide, stepsFor } from "@athena/contracts";
import { HTTPError } from "nitro";
import { listMemberNames } from "../queries/identity/memberships";
import * as queries from "../queries/workflow/requests";

function refuse(status: number, statusText: string, message: string, params?: Record<string, string>) {
  return new HTTPError({
    status,
    statusText,
    message,
    ...(params
      ? {
          data: { params },
        }
      : {}),
  });
}

export const requestErrors = {
  typeNotFound: () => refuse(404, "REQUEST_TYPE_NOT_FOUND", "This kind of request does not exist."),
  typeOff: () => refuse(409, "REQUEST_TYPE_OFF", "This kind of request is no longer used."),
  typeNameTaken: () => refuse(409, "REQUEST_TYPE_TAKEN", "There is already a kind of request with this name."),
  notFound: () => refuse(404, "REQUEST_NOT_FOUND", "This request does not exist."),
  amountMissing: () => refuse(409, "REQUEST_AMOUNT_MISSING", "This kind of request needs an amount."),
  approverMissing: (step: number) => refuse(
    409,
    "APPROVER_MISSING",
    "Nobody can decide one of the steps.",
    {
      step: String(step),
    },
  ),
  settled: () => refuse(409, "REQUEST_SETTLED", "This request was already settled."),
  notYours: () => refuse(403, "REQUEST_NOT_YOURS", "This request does not wait for you."),
  personNotFound: () => refuse(409, "STAND_IN_NOT_FOUND", "Choose an active colleague."),
};

type Step = {
  approver: ApproverKind;
  positionId: string | null;
  roleId: string | null;
  systemRole: MembershipRole | null;
  userId: string | null;
};
type Chart = { id: string; parent_id: string | null; holders: string[] }[];

/**
 * The people who can decide a step, never the sender. Somebody who would decide their own request is replaced by who
 * they report to. Only active staff of the school count.
 */
export function approversOf(
  step: Step,
  { requesterId, staff, chart, institutionId }: { requesterId: string; staff: SchoolStaff; chart: Chart; institutionId: string },
): string[] {
  const active = new Set(staff.map(member => member.userId));
  const working = chart.map(position => ({
    ...position,
    holders: position.holders.filter(id => active.has(id)),
  }));
  const managers = () => managersOf(requesterId, working);

  const chosen = (() => {
    switch (step.approver) {
      case "manager":
        return managers();
      case "position":
        return working.find(position => position.id === step.positionId)?.holders ?? [];
      case "role":
        return staff.filter(member => (step.roleId
          ? member.roleAssignments.some(({ roleId, institutionIds }) => roleId === step.roleId
            && (institutionIds.length === 0 || institutionIds.includes(institutionId)))
          : member.role === step.systemRole)).map(member => member.userId);
      case "person":
        return step.userId && active.has(step.userId)
          ? [step.userId]
          : [];
    }
  })();
  const others = chosen.filter(id => id !== requesterId);
  return others.length === 0 && chosen.includes(requesterId)
    ? managers()
    : others;
}

export function toRequestType(row: RequestTypeRow): RequestTypeDto {
  return {
    id: row.id,
    institution_id: row.institutionId,
    name: row.name,
    description: row.description,
    asks_amount: row.asksAmount,
    active: row.active,
    steps: row.steps.map(step => ({
      approver: step.approver,
      position_id: step.positionId,
      role_id: step.roleId,
      system_role: step.systemRole,
      user_id: step.userId,
      min_amount_minor: step.minAmountMinor,
      label: step.position?.title ?? step.role?.name ?? step.user?.name ?? null,
    })),
  };
}

export async function saveRequestType(
  db: DbClient,
  tenantId: string,
  input: RequestTypeInput,
  id?: string,
): Promise<RequestTypeDto> {
  const values = {
    name: input.name,
    description: input.description,
    asksAmount: input.asks_amount,
    active: input.active,
  };
  const before = id
    ? await queries.findRequestType(db, tenantId, id)
    : null;
  if (id && before?.institutionId !== input.institution_id) throw requestErrors.typeNotFound();
  const typeId = id ?? await queries.insertRequestType(db, { ...values, tenantId, institutionId: input.institution_id });
  if (id) await queries.updateRequestType(db, tenantId, id, values);
  await queries.replaceTypeSteps(db, { tenantId, institutionId: input.institution_id, typeId }, input.steps.map(step => ({
    approver: step.approver,
    positionId: step.position_id,
    roleId: step.role_id,
    systemRole: step.system_role,
    userId: step.user_id,
    minAmountMinor: step.min_amount_minor,
  })));
  const saved = await queries.findRequestType(db, tenantId, typeId);
  if (!saved) throw requestErrors.typeNotFound();
  return toRequestType(saved);
}

export type RequestActor = {
  id: string;
  managesRequests: boolean;
  /** People this person stands in for today. */
  standsInFor: string[];
};

function openStep(row: RequestRow) {
  return row.status === "pending"
    ? row.steps.find(step => step.status === "open") ?? null
    : null;
}
function canDecide(row: RequestRow, actor: RequestActor): boolean {
  const step = openStep(row);
  return step !== null && mayDecide({
    actorId: actor.id,
    requesterId: row.requesterUserId,
    approverIds: step.approverUserIds,
    standsInFor: actor.standsInFor,
    managesRequests: actor.managesRequests,
  });
}

/** Those who sent it, decide it or manage requests. */
export function maySee(row: RequestRow, actor: RequestActor): boolean {
  return actor.managesRequests
    || row.requesterUserId === actor.id
    || row.steps.some(step => step.approverUserIds.some(id => id === actor.id || actor.standsInFor.includes(id))
      || step.decidedByUserId === actor.id);
}

export async function toRequests(db: DbClient, tenantId: string, rows: RequestRow[], actor: RequestActor): Promise<StaffRequest[]> {
  const ids = new Set(rows.flatMap(row => row.steps.flatMap(step => [
    ...step.approverUserIds,
    ...(step.decidedByUserId
      ? [step.decidedByUserId]
      : []),
  ])));
  const names = new Map((await listMemberNames(db, tenantId, [...ids])).map(person => [person.id, person.name]));
  return rows.map(row => ({
    id: row.id,
    institution_id: row.institutionId,
    type_id: row.typeId,
    type_name: row.typeName,
    title: row.title,
    details: row.details,
    amount_minor: row.amountMinor,
    status: row.status,
    requester_id: row.requesterUserId,
    requester_name: row.requester.name,
    created_at: row.createdAt.toISOString(),
    steps: row.steps.map(step => ({
      sequence: step.sequence,
      approver: step.approver,
      label: step.label,
      system_role: step.systemRole,
      status: step.status,
      approvers: step.approverUserIds.flatMap(id => names.get(id) ?? []),
      decided_by: step.decidedByUserId && (names.get(step.decidedByUserId) ?? null),
      decided_at: step.decidedAt?.toISOString() ?? null,
      comment: step.comment,
    })),
    can_decide: canDecide(row, actor),
    can_withdraw: row.status === "pending" && row.requesterUserId === actor.id,
  }));
}

async function answer(
  db: DbClient,
  tenantId: string,
  id: string,
  actor: RequestActor,
  notices: SavedRequest["notices"],
  repeated = false,
): Promise<SavedRequest> {
  const row = await queries.findRequest(db, tenantId, id);
  if (!row || !maySee(row, actor)) throw requestErrors.notFound();
  const [data] = await toRequests(db, tenantId, [row], actor);
  return { data: data!, notices, repeated };
}

/** Who hears that a step waits for them: those who decide it and whoever stands in for them today. */
async function decidersToTell(
  db: DbClient,
  tenantId: string,
  approverIds: string[],
  requesterId: string,
  staff: SchoolStaff,
  today: string,
): Promise<SavedRequest["notices"]> {
  const ids = new Set([
    ...approverIds,
    ...await queries.listStandInsOf(db, tenantId, approverIds, today),
  ]);
  return staff
    .filter(member => ids.has(member.userId) && member.userId !== requesterId && member.user)
    .map(member => ({ kind: "decide", name: member.user!.name, email: member.user!.email }));
}

export async function sendRequest(
  db: DbClient,
  tenantId: string,
  input: SendRequest,
  actor: RequestActor,
  today: string,
): Promise<SavedRequest> {
  const before = await queries.findRequest(db, tenantId, input.id);
  if (before) {
    if (before.requesterUserId !== actor.id) throw requestErrors.notFound();
    return answer(db, tenantId, input.id, actor, [], true);
  }

  const type = await queries.findRequestType(db, tenantId, input.type_id);
  if (!type || type.institutionId !== input.institution_id) throw requestErrors.typeNotFound();
  if (!type.active) throw requestErrors.typeOff();
  if (type.asksAmount && input.amount_minor === null) throw requestErrors.amountMissing();

  const staff = await queries.listSchoolStaff(db, tenantId, input.institution_id);
  const chart = (await queries.listChart(db, tenantId, input.institution_id)).map(position => ({
    id: position.id,
    title: position.title,
    parent_id: position.parentId,
    holders: position.holders.map(holder => holder.userId),
  }));
  const steps = stepsFor(type.steps.map(step => ({ ...step, min_amount_minor: step.minAmountMinor })), input.amount_minor)
    .map((step) => {
      const approverUserIds = approversOf(step, {
        requesterId: actor.id,
        staff,
        chart,
        institutionId: input.institution_id,
      });
      // Better to refuse now than to let a request wait for nobody.
      if (approverUserIds.length === 0) throw requestErrors.approverMissing(step.sequence);
      return {
        approver: step.approver,
        label: step.position?.title ?? step.role?.name ?? step.user?.name ?? null,
        systemRole: step.systemRole,
        approverUserIds,
      };
    });

  const added = await queries.insertRequest(db, {
    id: input.id,
    tenantId,
    institutionId: input.institution_id,
    typeId: type.id,
    typeName: type.name,
    requesterUserId: actor.id,
    title: input.title,
    details: input.details,
    amountMinor: type.asksAmount
      ? input.amount_minor
      : null,
  });
  // The same request arrived twice at once, and the other one was first.
  if (!added) return answer(db, tenantId, input.id, actor, [], true);
  await queries.insertRequestSteps(db, steps.map((step, index) => ({
    ...step,
    tenantId,
    institutionId: input.institution_id,
    requestId: input.id,
    sequence: index + 1,
    status: index === 0
      ? "open" as const
      : "waiting" as const,
  })));
  return answer(
    db,
    tenantId,
    input.id,
    actor,
    await decidersToTell(db, tenantId, steps[0]!.approverUserIds, actor.id, staff, today),
  );
}

export async function decideRequest(
  db: DbClient,
  tenantId: string,
  id: string,
  input: { approve: boolean; comment: string | null; today: string },
  actor: RequestActor,
): Promise<SavedRequest> {
  await queries.lockRequest(db, tenantId, id);
  const row = await queries.findRequest(db, tenantId, id);
  if (!row || !maySee(row, actor)) throw requestErrors.notFound();
  const step = openStep(row);
  if (!step) throw requestErrors.settled();
  if (!canDecide(row, actor)) throw requestErrors.notYours();

  await queries.updateRequestStep(db, tenantId, step.id, {
    status: input.approve
      ? "approved"
      : "declined",
    decidedByUserId: actor.id,
    decidedAt: new Date(),
    comment: input.comment,
  });
  const next = input.approve
    ? row.steps.find(item => item.status === "waiting")
    : undefined;
  if (next) {
    await queries.updateRequestStep(db, tenantId, next.id, { status: "open" });
    const staff = await queries.listSchoolStaff(db, tenantId, row.institutionId);
    return answer(
      db,
      tenantId,
      id,
      actor,
      await decidersToTell(db, tenantId, next.approverUserIds, row.requesterUserId, staff, input.today),
    );
  }

  const status = input.approve
    ? "approved" as const
    : "declined" as const;
  await queries.setRequestStatus(db, tenantId, id, status);
  return answer(db, tenantId, id, actor, [
    { kind: status, name: row.requester.name, email: row.requester.email },
  ]);
}

export async function withdrawRequest(db: DbClient, tenantId: string, id: string, actor: RequestActor): Promise<SavedRequest> {
  await queries.lockRequest(db, tenantId, id);
  const row = await queries.findRequest(db, tenantId, id);
  if (!row || row.requesterUserId !== actor.id) throw requestErrors.notFound();
  if (row.status !== "pending") throw requestErrors.settled();
  await queries.setRequestStatus(db, tenantId, id, "withdrawn");
  return answer(db, tenantId, id, actor, []);
}
