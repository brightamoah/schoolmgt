import { z } from "zod";
import { apiEnvelopeSchema, emailSchema, uuidV7Schema } from "../common";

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
  template: mailTemplateSchema,
  data: mailTemplateDataSchema.default({}),
});

/** Messages one request sends over one connection, so it answers before callers stop waiting. */
export const MAIL_BATCH = 10;
export const sendNoticesRequestSchema = z.object({
  tenant_id: uuidV7Schema,
  notices: z.array(z.object({ to: emailSchema, data: mailTemplateDataSchema })).min(1).max(MAIL_BATCH),
});
export const sendNoticesResponseSchema = apiEnvelopeSchema(z.object({
  /** One answer per notice, in the same order. */
  sent: z.array(z.boolean()),
}));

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
