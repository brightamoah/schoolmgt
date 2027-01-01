import { z } from "zod";
import { minorAmountSchema, positiveMinorAmountSchema } from "../billing/money";
import { apiEnvelopeSchema, isoDateSchema, optionalTextSchema, uuidV7Schema } from "../common";
import { accountSessionSchema } from "../identity/account";
import { membershipRoleSchema } from "../identity/membership";
import { optionalChangeField } from "../system/deviceChange";

/**
 * Who decides a step:
 * - `manager`: whoever the sender reports to in the organogram;
 * - `position`: the holders of a position;
 * - `role`: everybody with a role in the school;
 * - `person`: one named person.
 */
export const approverKindSchema = z.enum([
  "manager",
  "position",
  "role",
  "person",
]);
export type ApproverKind = z.infer<typeof approverKindSchema>;

export const requestStatusSchema = z.enum([
  "pending",
  "approved",
  "declined",
  "withdrawn",
]);
export type RequestStatus = z.infer<typeof requestStatusSchema>;
export const requestStepStatusSchema = z.enum([
  "waiting",
  "open",
  "approved",
  "declined",
]);

// ── Kinds of requests and their steps ───────────────────────────────────────────────────────────

const stepFields = {
  approver: approverKindSchema,
  position_id: uuidV7Schema.nullable().default(null),
  /** One of the school's own roles, or else a built-in one. */
  role_id: uuidV7Schema.nullable().default(null),
  system_role: membershipRoleSchema.nullable().default(null),
  user_id: uuidV7Schema.nullable().default(null),
  /** Only asked from this amount on. */
  min_amount_minor: positiveMinorAmountSchema.nullable().default(null),
};
const stepInputSchema = z.object(stepFields).refine((step) => {
  const named = [step.position_id, step.role_id ?? step.system_role, step.user_id];
  const needed = {
    manager: null,
    position: 0,
    role: 1,
    person: 2,
  }[step.approver];
  return named.every((value, index) => (value !== null) === (index === needed));
}, "Choose who decides this step.");
export type RequestTypeStep = z.infer<typeof stepInputSchema>;

const MOST_STEPS = 6;
const requestTypeFields = {
  name: z.string().trim().min(2).max(80),
  description: optionalTextSchema(300),
  asks_amount: z.boolean().default(false),
  active: z.boolean().default(true),
  steps: z.array(stepInputSchema).min(1).max(MOST_STEPS),
};
type TypeInput = { asks_amount: boolean; steps: { min_amount_minor: number | null }[] };
function checkType(input: TypeInput, ctx: z.RefinementCtx) {
  const add = (message: string) => ctx.addIssue({
    code: "custom",
    path: ["steps"],
    message,
  });
  if (!input.asks_amount && input.steps.some(step => step.min_amount_minor !== null)) add("Steps by amount need a request with an amount.");
  if (input.steps.every(step => step.min_amount_minor !== null)) add("One step has to decide every request, whatever its amount.");
}
export const requestTypeInputSchema = z.object({ institution_id: uuidV7Schema, ...requestTypeFields }).superRefine(checkType);
export type RequestTypeInput = z.infer<typeof requestTypeInputSchema>;
export const requestTypeWithSessionInputSchema = z
  .object({
    ...accountSessionSchema.shape,
    institution_id: uuidV7Schema,
    ...requestTypeFields,
  })
  .superRefine(checkType);

export const requestTypeSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  name: z.string(),
  description: z.string().nullable(),
  asks_amount: z.boolean(),
  active: z.boolean(),
  steps: z.array(z.object({
    ...stepFields,
    min_amount_minor: minorAmountSchema.nullable(),
    /** The position, role or person by name; null for the manager and built-in roles, which are translated. */
    label: z.string().nullable(),
  })),
});
export type RequestType = z.infer<typeof requestTypeSchema>;
export const requestTypeResponseSchema = apiEnvelopeSchema(requestTypeSchema);

/** The kinds somebody can send; with `choices`, also what an administrator needs to change them. */
export const requestSetupSchema = z.object({
  types: z.array(requestTypeSchema),
  choices: z.object({
    positions: z.array(z.object({
      id: uuidV7Schema,
      title: z.string(),
    })),
    roles: z.array(z.object({
      id: uuidV7Schema,
      name: z.string(),
    })),
    people: z.array(z.object({
      id: uuidV7Schema,
      name: z.string(),
    })),
  }).nullable(),
});
export type RequestSetup = z.infer<typeof requestSetupSchema>;
export const requestSetupResponseSchema = apiEnvelopeSchema(requestSetupSchema);

// ── Requests ────────────────────────────────────────────────────────────────────────────────────

export const requestStepSchema = z.object({
  sequence: z.number().int(),
  approver: approverKindSchema,
  label: z.string().nullable(),
  system_role: membershipRoleSchema.nullable(),
  status: requestStepStatusSchema,
  /** Who can decide it; any one of them is enough. */
  approvers: z.array(z.string()),
  decided_by: z.string().nullable(),
  decided_at: z.iso.datetime().nullable(),
  comment: z.string().nullable(),
});
export const staffRequestSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  type_id: uuidV7Schema,
  type_name: z.string(),
  title: z.string(),
  details: z.string().nullable(),
  amount_minor: minorAmountSchema.nullable(),
  status: requestStatusSchema,
  requester_id: uuidV7Schema,
  requester_name: z.string(),
  created_at: z.iso.datetime(),
  steps: z.array(requestStepSchema),
  /** What the person who asks may do with it. */
  can_decide: z.boolean(),
  can_withdraw: z.boolean(),
});
export type StaffRequest = z.infer<typeof staffRequestSchema>;
export const staffRequestResponseSchema = apiEnvelopeSchema(staffRequestSchema);
export const staffRequestListResponseSchema = apiEnvelopeSchema(z.array(staffRequestSchema));

/** `mine`: what I sent. `decide`: what waits for me. `all`: every request of the school. */
export const requestBoxSchema = z.enum(["mine", "decide", "all"]);
export type RequestBox = z.infer<typeof requestBoxSchema>;
export const requestListQuerySchema = z.object({
  institution_id: uuidV7Schema,
  box: requestBoxSchema.default("mine"),
});
export const requestListWithSessionQuerySchema = requestListQuerySchema.extend(accountSessionSchema.shape);
export const requestSetupQuerySchema = z.object({
  institution_id: uuidV7Schema,
  choices: z.stringbool().default(false),
});
export const requestSetupWithSessionQuerySchema = requestSetupQuerySchema.extend(accountSessionSchema.shape);

export const sendRequestSchema = z.object({
  /** Made on the device, so a request that arrives twice counts once. */
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  type_id: uuidV7Schema,
  title: z.string().trim().min(3).max(140),
  details: optionalTextSchema(2000),
  amount_minor: positiveMinorAmountSchema.nullable().default(null),
  ...optionalChangeField,
});
export type SendRequest = z.infer<typeof sendRequestSchema>;
export const sendRequestWithSessionSchema = sendRequestSchema.extend(accountSessionSchema.shape);

const decisionFields = {
  approve: z.boolean(),
  comment: optionalTextSchema(500),
};
type Decision = { approve: boolean; comment: string | null };
const saysWhy = (input: Decision) => input.approve || input.comment !== null;
const whyIssue = {
  path: ["comment"],
  message: "Say why you decline.",
};
export const decideRequestSchema = z.object(decisionFields).refine(saysWhy, whyIssue);
export const decideRequestWithSessionSchema = z
  .object({
    ...accountSessionSchema.shape,
    today: isoDateSchema,
    ...decisionFields,
  })
  .refine(saysWhy, whyIssue);

/** Internal: the portal emails these people and takes them out of the answer. */
export const requestNoticeSchema = z.object({
  kind: z.enum(["decide", "approved", "declined"]),
  name: z.string(),
  email: z.email(),
});
export const savedRequestResponseSchema = z.object({
  data: staffRequestSchema,
  notices: z.array(requestNoticeSchema),
  repeated: z.boolean(),
});
export type SavedRequest = z.infer<typeof savedRequestResponseSchema>;

// ── Stand-ins ───────────────────────────────────────────────────────────────────────────────────

export const standInSchema = z.object({
  user_id: uuidV7Schema,
  name: z.string(),
  starts_on: isoDateSchema,
  ends_on: isoDateSchema,
});
export const standInPageSchema = z.object({
  current: standInSchema.nullable(),
  people: z.array(z.object({
    id: uuidV7Schema,
    name: z.string(),
  })),
});
export type StandInPage = z.infer<typeof standInPageSchema>;
export const standInPageResponseSchema = apiEnvelopeSchema(standInPageSchema);
/** `null` ends it. */
export const saveStandInSchema = z.object({
  stand_in: z.object({ user_id: uuidV7Schema, starts_on: isoDateSchema, ends_on: isoDateSchema })
    .refine(value => value.ends_on >= value.starts_on, {
      path: ["ends_on"],
      message: "The end is before the start.",
    })
    .nullable(),
});
export const saveStandInWithSessionSchema = saveStandInSchema.extend(accountSessionSchema.shape);

// ── Rules ───────────────────────────────────────────────────────────────────────────────────────

/** The steps a request of this amount goes through. */
export function stepsFor<T extends { min_amount_minor: number | null }>(steps: readonly T[], amountMinor: number | null): T[] {
  return steps.filter(step => step.min_amount_minor === null || (amountMinor ?? 0) >= step.min_amount_minor);
}

type ChartPosition = { id: string; parent_id: string | null; holders: readonly string[] };

/**
 * Who somebody reports to: the holders of the position above theirs. An empty position, or one they hold themselves,
 * passes the question on to the one above it. Empty when nobody is above them.
 */
export function managersOf(userId: string, chart: readonly ChartPosition[]): string[] {
  const byId = new Map(chart.map(position => [position.id, position]));
  const found = new Set<string>();
  for (const own of chart.filter(position => position.holders.includes(userId))) {
    const seen = new Set<string>([own.id]);
    let above = own.parent_id === null
      ? undefined
      : byId.get(own.parent_id);
    while (above && !seen.has(above.id)) {
      seen.add(above.id);
      if (above.holders.length > 0 && !above.holders.includes(userId)) {
        for (const holder of above.holders) found.add(holder);
        break;
      }
      above = above.parent_id === null
        ? undefined
        : byId.get(above.parent_id);
    }
  }
  return [...found];
}

/** Nobody decides their own request. Somebody standing in, or a manager of requests, may help out. */
export function mayDecide(input: {
  actorId: string;
  requesterId: string;
  approverIds: readonly string[];
  /** People this person stands in for today. */
  standsInFor: readonly string[];
  managesRequests: boolean;
}): boolean {
  if (input.actorId === input.requesterId) return false;
  return input.managesRequests
    || input.approverIds.includes(input.actorId)
    || input.approverIds.some(id => id !== input.requesterId && input.standsInFor.includes(id));
}
