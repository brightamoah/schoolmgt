import { z } from "zod";
import {
  apiEnvelopeSchema,
  institutionScopeSchema,
  isoDateSchema,
  optionalTextSchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";
import { institutionSchema } from "../tenant/institutions";
import { invoiceDetailSchema, invoiceFilterSchema } from "./invoices";

/** Mirrors `billing.invoice_layout`. */
export const invoiceLayoutSchema = z.enum(["classic", "banner", "centered"]);
export type InvoiceLayout = z.infer<typeof invoiceLayoutSchema>;

/** Mirrors `billing.paper_size`. */
export const paperSizeSchema = z.enum(["a4", "a5", "letter"]);
export type PaperSize = z.infer<typeof paperSizeSchema>;

const designFields = {
  layout: invoiceLayoutSchema,
  paper_size: paperSizeSchema,
  /** `#rrggbb`, or null to follow the school's own colour. */
  accent_color: z.string().regex(/^#[0-9a-f]{6}$/).nullable(),
  show_logo: z.boolean(),
  /** Address, phone, email and website of the school. */
  show_contact: z.boolean(),
  /** What was already paid and what is left. */
  show_balance: z.boolean(),
  /** Replaces the word "Invoice", for example "School fees bill". */
  heading: optionalTextSchema(40),
  /** Bank account or mobile money details. */
  payment_instructions: optionalTextSchema(600),
  footer_note: optionalTextSchema(300),
  /** Adds a line to sign on, for example "Bursar". */
  signature_label: optionalTextSchema(60),
};

export const invoiceDesignSchema = z.object(designFields);
export type InvoiceDesign = z.infer<typeof invoiceDesignSchema>;

/** Used until a school saves its own design, and by "Use the default design". */
export const DEFAULT_INVOICE_DESIGN: InvoiceDesign = {
  layout: "classic",
  paper_size: "a4",
  accent_color: null,
  show_logo: true,
  show_contact: true,
  show_balance: true,
  heading: null,
  payment_instructions: null,
  footer_note: null,
  signature_label: null,
};

export const invoiceDesignResponseSchema = apiEnvelopeSchema(invoiceDesignSchema);
export const invoiceDesignQuerySchema = z.object({ institution_id: uuidV7Schema });
export const invoiceDesignWithTenantQuerySchema = institutionScopeSchema;
export const saveInvoiceDesignRequestSchema = invoiceDesignQuerySchema.extend(designFields);
export const saveInvoiceDesignWithTenantRequestSchema = saveInvoiceDesignRequestSchema.extend(tenantScopeSchema.shape);

// ── Export ──────────────────────────────────────────────────────────────────────────────────────

/** Invoices on one export page: a browser prints this many without trouble. */
export const INVOICE_EXPORT_PAGE_SIZE = 100;

/** One invoice (`invoice_id`), one learner's invoices, or everything a filter finds. */
export const invoiceExportQuerySchema = z.object({
  institution_id: uuidV7Schema,
  invoice_id: uuidV7Schema.optional(),
  learner_id: uuidV7Schema.optional(),
  state: invoiceFilterSchema.default("all"),
  search: z.string().trim().max(120).optional(),
  class_group_id: uuidV7Schema.optional(),
  /** Chosen invoices, separated by commas. */
  ids: z.string().transform(value => value.split(",").filter(Boolean)).pipe(z.array(uuidV7Schema).max(100)).optional(),
  page: z.coerce.number().int().positive().max(10_000).default(1),
});
export const invoiceExportWithTenantQuerySchema = invoiceExportQuerySchema.extend({
  ...tenantScopeSchema.shape,
  today: isoDateSchema,
});
export type InvoiceExportWithTenantQuery = z.infer<typeof invoiceExportWithTenantQuerySchema>;

/** What a family may export; the learner is in the address and the user comes from the session. */
export const familyInvoiceExportQuerySchema = z.object({
  invoice_id: uuidV7Schema.optional(),
});
export const familyInvoiceExportWithTenantQuerySchema = institutionScopeSchema.extend({
  user_id: uuidV7Schema,
  today: isoDateSchema,
  invoice_id: uuidV7Schema.optional(),
});
export type FamilyInvoiceExportWithTenantQuery = z.infer<typeof familyInvoiceExportWithTenantQuerySchema>;

export const invoiceExportSchema = z.object({
  design: invoiceDesignSchema,
  invoices: z.array(invoiceDetailSchema),
  total: z.number().int().nonnegative(),
});
export type InvoiceExport = z.infer<typeof invoiceExportSchema>;
export const invoiceExportResponseSchema = apiEnvelopeSchema(invoiceExportSchema);

/** What the browser gets: the export plus the school, for its name and contact details. */
export const invoiceExportPageResponseSchema = apiEnvelopeSchema(invoiceExportSchema.extend({ institution: institutionSchema }));
export type InvoiceExportPage = z.infer<typeof invoiceExportPageResponseSchema>["data"];
