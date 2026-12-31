import { z } from "zod";
import { mailLogoSchema } from "../billing/documentMail";
import { apiEnvelopeSchema, emailSchema, paginatedSchema, paginationQuerySchema, uuidV7Schema } from "../common";
import { mailInvoiceSchema } from "./invoiceMail";
import { mailReceiptSchema } from "./receiptMail";

export const mailTemplateSchema = z.enum([
  "verify_email",
  "complete_signup",
  "account_exists",
  "reset_password",
  "password_changed",
  "invitation",
  "application_received",
  "application_update",
  "notice",
  "invoice",
  "receipt",
  "mail_test",
]);

export type MailTemplate = z.infer<typeof mailTemplateSchema>;

/** What an email is about. Each purpose can have its own sender address. */
export const mailPurposeSchema = z.enum(["account", "invitation", "admissions"]);
export type MailPurpose = z.infer<typeof mailPurposeSchema>;

/** Which purpose each email belongs to. A new template must be given one here. */
export const mailPurposeOf: Record<MailTemplate, MailPurpose> = {
  verify_email: "account",
  complete_signup: "account",
  account_exists: "account",
  reset_password: "account",
  password_changed: "account",
  notice: "account",
  invoice: "account",
  receipt: "account",
  mail_test: "account",
  invitation: "invitation",
  application_received: "admissions",
  application_update: "admissions",
};

const optionalAddress = z.preprocess(
  value => (value === "" || value === undefined
    ? null
    : value),
  emailSchema.nullable(),
);

/** An empty address means: use the main one. */
export const mailSenderSchema = z.object({
  from_email: optionalAddress,
  reply_to: optionalAddress,
});
export type MailSender = z.infer<typeof mailSenderSchema>;

export const mailSendersSchema = z.object({
  account: mailSenderSchema,
  invitation: mailSenderSchema,
  admissions: mailSenderSchema,
});
export type MailSenders = z.infer<typeof mailSendersSchema>;

export const mailSendersWithTenantRequestSchema = mailSendersSchema.extend({ tenant_id: uuidV7Schema });

export const mailTemplateDataSchema = z.record(z.string(), z.string().max(2048));

export const sendMailRequestSchema = z.object({
  /** Null for the system's own mail (the owner console), which always uses the application's server. */
  tenant_id: uuidV7Schema.nullable(),
  to: emailSchema,
  /** Invoices and receipts only go through the queue, which draws their PDF. */
  template: mailTemplateSchema.exclude(["invoice", "receipt"]),
  data: mailTemplateDataSchema.default({}),
});

/** Emails delivered together, over one connection to the mail server. */
export const MAIL_BATCH = 10;
/** Emails one request may hand to the queue. */
export const MAIL_QUEUE_LIMIT = 100;

export const queueMailRequestSchema = z.object({
  tenant_id: uuidV7Schema,
  /** What these emails belong to, such as an announcement. */
  batch_id: uuidV7Schema.nullish().transform(value => value ?? null),
  /** Printed on the PDF of every invoice and receipt in this request. */
  logo: mailLogoSchema.nullish().transform(value => value ?? null),
  messages: z.array(z.object({
    to: emailSchema,
    template: mailTemplateSchema,
    data: mailTemplateDataSchema.default({}),
    /** Only for the `invoice` template, which needs it instead of `data`. */
    invoice: mailInvoiceSchema.optional(),
    /** Only for the `receipt` template, in the same way. */
    receipt: mailReceiptSchema.optional(),
    /** The same key is never queued twice. */
    dedupe_key: z.string().max(400).optional(),
  }).refine(message => (message.template === "invoice") === Boolean(message.invoice)
    && (message.template === "receipt") === Boolean(message.receipt), {
    message: "An invoice or receipt email needs its document, and no other email has one.",
  })).min(1).max(MAIL_QUEUE_LIMIT),
});
export type QueueMailRequest = z.input<typeof queueMailRequestSchema>;
export const queueMailResponseSchema = apiEnvelopeSchema(z.object({
  queued: z.number().int().nonnegative(),
}));

/** What a queue message holds: ids only, never an address or a link. */
export const mailJobSchema = z.object({
  tenant_id: uuidV7Schema,
  ids: z.array(uuidV7Schema).min(1).max(MAIL_BATCH),
});
export type MailJob = z.infer<typeof mailJobSchema>;
export const deliverMailResponseSchema = apiEnvelopeSchema(z.object({
  /** Seconds until these should be tried again; null when nothing is left to do. */
  retry_in: z.number().int().positive().nullable(),
}));

export const mailMessageStatusSchema = z.enum(["queued", "sending", "sent", "failed"]);
export type MailMessageStatus = z.infer<typeof mailMessageStatusSchema>;
export const mailMessageSchema = z.object({
  id: uuidV7Schema,
  template: mailTemplateSchema,
  recipient: z.string(),
  subject: z.string(),
  status: mailMessageStatusSchema,
  attempts: z.number().int().nonnegative(),
  last_error: z.string().nullable(),
  /** False once its link is too old to be useful. */
  can_retry: z.boolean(),
  created_at: z.iso.datetime(),
  sent_at: z.iso.datetime().nullable(),
});
export type MailMessage = z.infer<typeof mailMessageSchema>;
/** How one email is doing, for the screen of whatever it was sent for. */
export const mailProgressSchema = mailMessageSchema.pick({ status: true, last_error: true, created_at: true });
export type MailProgress = z.infer<typeof mailProgressSchema>;
export const latestMailRequestSchema = z.object({
  tenant_id: uuidV7Schema,
  template: mailTemplateSchema,
  recipients: z.array(z.string()).min(1).max(500),
});
export const latestMailResponseSchema = apiEnvelopeSchema(z.array(mailProgressSchema.extend({
  recipient: z.string(),
})));
export const mailMessageListQuerySchema = paginationQuerySchema.extend({
  status: mailMessageStatusSchema.optional(),
});
export const mailMessageListWithTenantQuerySchema = mailMessageListQuerySchema.extend({ tenant_id: uuidV7Schema });
export const mailMessageListResponseSchema = paginatedSchema(mailMessageSchema);
export type MailMessageListResponse = z.infer<typeof mailMessageListResponseSchema>;
export const retryMailRequestSchema = z.object({ tenant_id: uuidV7Schema });

/** `email` names the message in the toast and the audit log. */
export const retryMailResponseSchema = apiEnvelopeSchema(z.object({
  email: z.string(),
}));

/** How far the emails of one batch are. */
export const mailBatchCountsSchema = z.object({
  waiting: z.number().int().nonnegative(),
  sent: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
});
export type MailBatchCounts = z.infer<typeof mailBatchCountsSchema>;
export const mailBatchesRequestSchema = z.object({
  tenant_id: uuidV7Schema,
  batch_ids: z.array(uuidV7Schema).min(1).max(100),
});
export const mailBatchesResponseSchema = apiEnvelopeSchema(z.record(z.string(), mailBatchCountsSchema));

export type SendMailRequest = z.infer<typeof sendMailRequestSchema>;

export const mailDeliveryResultSchema = z.object({
  delivered: z.boolean(),
  transport: z.enum(["smtp", "log"]),
  source: z.enum(["tenant", "default"]),
});

export type MailDeliveryResult = z.infer<typeof mailDeliveryResultSchema>;

export const mailSendResponseSchema = apiEnvelopeSchema(mailDeliveryResultSchema);

/** Submission ports only: 465 (implicit TLS) and 587 (STARTTLS). Port 25 is blocked on Workers. */
export const smtpPortSchema = z.coerce.number().int().refine(port => port === 465 || port === 587, {
  message: "Use port 465 (TLS) or 587 (STARTTLS).",
});

const ipv4Pattern = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const blockedHostPattern = /(?:^|\.)(?:localhost|local|internal|localdomain)$/i;

/**
 * A public DNS hostname. IP literals and local names are rejected so a tenant admin cannot point
 * the notification service at internal addresses (SSRF).
 */
export const smtpHostSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(253)
  .regex(/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, {
    message: "Enter a public SMTP host name, for example smtp.example.org.",
  })
  .refine(host => !ipv4Pattern.test(host) && !blockedHostPattern.test(host), {
    message: "Enter a public SMTP host name, for example smtp.example.org.",
  });

const mailSettingsFieldsSchema = z.object({
  host: smtpHostSchema,
  port: smtpPortSchema,
  /** true = implicit TLS (port 465); false = STARTTLS (port 587). Derived from the port when omitted. */
  secure: z.boolean().optional(),
  username: z.string().trim().min(1).max(255),
  password: z.string().min(1).max(512),
  from_name: z.string().trim().min(1).max(120),
  from_email: emailSchema,
  reply_to: emailSchema.optional(),
});

function withTlsMode<T extends z.ZodType<{ port: number; secure?: boolean | undefined }>>(schema: T) {
  return schema
    .transform(input => ({ ...input, secure: input.secure ?? input.port === 465 }))
    .refine(input => input.secure === (input.port === 465), {
      message: "Port 465 uses TLS; port 587 uses STARTTLS.",
      path: ["secure"],
    });
}

export const mailSettingsInputSchema = withTlsMode(mailSettingsFieldsSchema);

export type MailSettingsInput = z.infer<typeof mailSettingsInputSchema>;

export const mailSettingsWithTenantRequestSchema = withTlsMode(
  mailSettingsFieldsSchema.extend({ tenant_id: uuidV7Schema }),
);

/**
 * Tenant SMTP settings without the password. When the tenant has none, only the sender identity of
 * the platform default is shown; the platform's own SMTP host and account stay private.
 */
export const mailSettingsViewSchema = z.object({
  configured: z.boolean(),
  source: z.enum(["tenant", "default"]),
  status: z.enum(["active", "disabled"]),
  provider: z.literal("smtp"),
  host: z.string().nullable(),
  port: z.number().int().nullable(),
  secure: z.boolean().nullable(),
  username: z.string().nullable(),
  from_name: z.string(),
  from_email: z.string(),
  reply_to: z.string().nullable(),
  /** The school's own sender per purpose; null while it uses the application's mail server. */
  senders: mailSendersSchema.nullable(),
});

export type MailSettingsView = z.infer<typeof mailSettingsViewSchema>;

export const mailSettingsResponseSchema = apiEnvelopeSchema(mailSettingsViewSchema);

export type MailSettingsResponse = z.infer<typeof mailSettingsResponseSchema>;

export const mailSettingsQuerySchema = z.object({
  tenant_id: uuidV7Schema,
});

export const mailTestRequestSchema = z.object({
  to: emailSchema,
  /** Sends the test from this purpose's address. */
  purpose: mailPurposeSchema.default("account"),
});

export const mailTestWithTenantRequestSchema = mailTestRequestSchema.extend({
  tenant_id: uuidV7Schema,
});

export const mailTestResponseSchema = apiEnvelopeSchema(mailDeliveryResultSchema);
