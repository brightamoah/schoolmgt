import { z } from "zod";
import {
  apiEnvelopeSchema,
  appLocaleSchema,
  appUrlSchema,
  emailSchema,
  paginatedSchema,
  paginationQuerySchema,
  uuidV7Schema,
} from "../common";
import { invitationStatusSchema } from "../identity/people";
import { moduleKeySchema } from "../tenant/modules";
import { tenantStatusSchema } from "../tenant/tenants";
import { consoleSessionSchema } from "./operators";

/** Short names that would read as a part of the system, or take an address it needs. */
const RESERVED_SLUGS = new Set([
  "account",
  "admin",
  "api",
  "app",
  "assets",
  "athena",
  "auth",
  "blog",
  "cdn",
  "console",
  "docs",
  "ftp",
  "help",
  "localhost",
  "login",
  "mail",
  "ns1",
  "ns2",
  "platform",
  "portal",
  "prod",
  "production",
  "root",
  "smtp",
  "staging",
  "status",
  "support",
  "system",
  "test",
  "www",
]);

/** Also refuses names ending in `-staging` or `-prod`, which another environment's route would catch. */
export function isReservedSchoolSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug) || /-(?:staging|prod)$/.test(slug);
}

/** The first part of a school's address, so it must be a valid host label. */
export const schoolSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(40)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use letters, numbers and single hyphens.")
  .refine(slug => !isReservedSchoolSlug(slug), "This short name is reserved.");

/** Suggests a short name from a school's name: "Akoma Learning Centre" → "akoma-learning-centre". */
export function suggestSchoolSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036F'’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40)
    .replace(/^-+|-+$/g, "");
}

/** `suffix` starts with `.` or `-`: `.athena.example`, or `-athena-staging.kayanest.app` on a shared domain. */
export function schoolHost(slug: string, suffix: string): string {
  return `${slug}${suffix}`;
}

export const platformSchoolSchema = z.object({
  id: uuidV7Schema,
  name: z.string(),
  slug: z.string(),
  /** The main address, or null when the school has none that works yet. */
  host: z.string().nullable(),
  status: tenantStatusSchema,
  created_at: z.iso.datetime(),
});
export type PlatformSchool = z.infer<typeof platformSchoolSchema>;

export const platformSchoolListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(120).optional(),
});
export const platformSchoolListWithSessionQuerySchema = platformSchoolListQuerySchema.extend(consoleSessionSchema.shape);

export const platformSchoolListResponseSchema = paginatedSchema(platformSchoolSchema).extend({
  /** What the system adds after the short name, for the form's preview. */
  host_suffix: z.string(),
});
export type PlatformSchoolListResponse = z.infer<typeof platformSchoolListResponseSchema>;

const administratorFields = {
  admin_name: z.string().trim().min(2).max(120),
  admin_email: emailSchema,
};

export const createSchoolRequestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: schoolSlugSchema,
  timezone: z.string().trim().min(1).max(64).refine((value) => {
    try {
      return Boolean(new Intl.DateTimeFormat("en", { timeZone: value }));
    }
    catch {
      return false;
    }
  }, "Choose a time zone from the list."),
  default_locale: appLocaleSchema,
  ...administratorFields,
});
export type CreateSchoolRequest = z.infer<typeof createSchoolRequestSchema>;

/** `app_url` only supplies the port in development; the link's host is the new school's own. */
export const createSchoolWithSessionRequestSchema = createSchoolRequestSchema.extend({
  ...consoleSessionSchema.shape,
  app_url: appUrlSchema,
});

/** Sends the first administrator a new link, to a corrected address if needed. */
export const inviteSchoolAdminRequestSchema = z.object(administratorFields);
export type InviteSchoolAdminRequest = z.infer<typeof inviteSchoolAdminRequestSchema>;
export const inviteSchoolAdminWithSessionRequestSchema = inviteSchoolAdminRequestSchema.extend({
  ...consoleSessionSchema.shape,
  app_url: appUrlSchema,
});

/** Closes a school to everyone, or opens it again. Nothing is deleted. */
export const setSchoolStatusRequestSchema = z.object({
  status: z.enum(["active", "suspended"]),
});
export const setSchoolStatusWithSessionRequestSchema = setSchoolStatusRequestSchema.extend(consoleSessionSchema.shape);

export const platformSchoolDetailsSchema = platformSchoolSchema.extend({
  /** What the schools of this customer may use. */
  allowed_modules: z.array(moduleKeySchema),
  /** True once somebody can sign in as the school's administrator. */
  has_admin: z.boolean(),
  /** The newest administrator invitation; null for schools created without one. */
  invitation: z.object({
    name: z.string(),
    email: z.email(),
    status: invitationStatusSchema,
    last_sent_at: z.iso.datetime(),
    expires_at: z.iso.datetime(),
  }).nullable(),
});
export type PlatformSchoolDetails = z.infer<typeof platformSchoolDetailsSchema>;
export const platformSchoolDetailsResponseSchema = apiEnvelopeSchema(platformSchoolDetailsSchema);

/** Internal: the portal turns `invitation_sent` into the right message. */
export const platformSchoolChangedResponseSchema = platformSchoolDetailsResponseSchema.extend({
  invitation_sent: z.boolean(),
});
export type PlatformSchoolChangedResponse = z.infer<typeof platformSchoolChangedResponseSchema>;
