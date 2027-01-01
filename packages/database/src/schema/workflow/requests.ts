import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, snakeCase, uniqueIndex } from "drizzle-orm/pg-core";
import { roles } from "../identity/roles";
import { membershipRoleEnum, users } from "../identity/users";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";

/** Requests and approvals. Written by identity-service only, in a schema of its own so it can move out. */
export const workflowSchema = snakeCase.schema("workflow");

export const approverKindEnum = workflowSchema.enum("approver_kind", [
  "manager",
  "position",
  "role",
  "person",
]);
export const requestStatusEnum = workflowSchema.enum("request_status", [
  "pending",
  "approved",
  "declined",
  "withdrawn",
]);
export const requestStepStatusEnum = workflowSchema.enum("request_step_status", [
  "waiting",
  "open",
  "approved",
  "declined",
]);

/** A kind of request a school has, such as "Transport" or "Repairs". */
export const requestTypes = workflowSchema.table(
  "request_types",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    name: t.text().notNull(),
    description: t.text(),
    asksAmount: t.boolean().notNull().default(false),
    /** Kinds that were used are switched off instead of deleted. */
    active: t.boolean().notNull().default(true),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t.timestamp({ withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
  }),
  table => [
    uniqueIndex("workflow_request_types_tenant_id_unique").on(table.tenantId, table.id),
    uniqueIndex("workflow_request_types_name_unique").on(table.tenantId, table.institutionId, sql`lower(${table.name})`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export const requestTypeSteps = workflowSchema.table(
  "request_type_steps",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    typeId: t.uuid().notNull(),
    sequence: t.integer().notNull(),
    approver: approverKindEnum().notNull(),
    /** `identity.positions.id`, by value: a position can be deleted, and sending then says what is missing. */
    positionId: t.uuid(),
    roleId: t.uuid().references(() => roles.id, { onDelete: "set null" }),
    systemRole: membershipRoleEnum(),
    userId: t.uuid().references(() => users.id, { onDelete: "set null" }),
    minAmountMinor: bigint({ mode: "number" }),
  }),
  table => [
    uniqueIndex("workflow_request_type_steps_unique").on(table.tenantId, table.typeId, table.sequence),
    foreignKey({
      name: "request_type_steps_type_fkey",
      columns: [table.tenantId, table.typeId],
      foreignColumns: [requestTypes.tenantId, requestTypes.id],
    }).onDelete("cascade"),
    check("workflow_request_type_steps_amount_check", sql`${table.minAmountMinor} > 0`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export const requests = workflowSchema.table(
  "requests",
  t => ({
    /** Made on the sender's device, so a request that arrives twice is there once. */
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    typeId: t.uuid().notNull(),
    /** As it was called when it was sent. */
    typeName: t.text().notNull(),
    requesterUserId: t.uuid().notNull().references(() => users.id),
    title: t.text().notNull(),
    details: t.text(),
    amountMinor: bigint({ mode: "number" }),
    status: requestStatusEnum().notNull().default("pending"),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t.timestamp({ withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
  }),
  table => [
    uniqueIndex("workflow_requests_tenant_id_unique").on(table.tenantId, table.id),
    index("workflow_requests_school_idx").on(table.tenantId, table.institutionId, table.createdAt),
    index("workflow_requests_requester_idx").on(table.tenantId, table.requesterUserId, table.createdAt),
    foreignKey({
      name: "requests_type_fkey",
      columns: [table.tenantId, table.typeId],
      foreignColumns: [requestTypes.tenantId, requestTypes.id],
    }),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** The steps of one request, as they were when it was sent. Changing the kind later does not change them. */
export const requestSteps = workflowSchema.table(
  "request_steps",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    requestId: t.uuid().notNull(),
    sequence: t.integer().notNull(),
    approver: approverKindEnum().notNull(),
    label: t.text(),
    systemRole: membershipRoleEnum(),
    /** Any one of them decides. Never the person who sent it. */
    approverUserIds: t.uuid().array().notNull(),
    status: requestStepStatusEnum().notNull().default("waiting"),
    decidedByUserId: t.uuid().references(() => users.id),
    decidedAt: t.timestamp({ withTimezone: true }),
    comment: t.text(),
  }),
  table => [
    uniqueIndex("workflow_request_steps_unique").on(table.tenantId, table.requestId, table.sequence),
    index("workflow_request_steps_open_idx").using("gin", table.approverUserIds).where(sql`status = 'open'`),
    foreignKey({
      name: "request_steps_request_fkey",
      columns: [table.tenantId, table.requestId],
      foreignColumns: [requests.tenantId, requests.id],
    }).onDelete("cascade"),
    check("workflow_request_steps_decided_check", sql`(${table.status} in ('approved', 'declined')) = (${table.decidedAt} is not null)`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** Who decides for somebody who is away. One at a time for each person. */
export const standIns = workflowSchema.table(
  "stand_ins",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    userId: t.uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    standInUserId: t.uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    startsOn: t.date({ mode: "string" }).notNull(),
    endsOn: t.date({ mode: "string" }).notNull(),
  }),
  table => [
    uniqueIndex("workflow_stand_ins_user_unique").on(table.tenantId, table.userId),
    index("workflow_stand_ins_stand_in_idx").on(table.tenantId, table.standInUserId),
    check("workflow_stand_ins_dates_check", sql`${table.endsOn} >= ${table.startsOn}`),
    check("workflow_stand_ins_self_check", sql`${table.standInUserId} <> ${table.userId}`),
    tenantIsolationPolicy(table.tenantId),
  ],
);
