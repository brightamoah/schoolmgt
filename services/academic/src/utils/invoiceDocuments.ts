import type {
  FamilyInvoiceExportWithTenantQuery,
  InvoiceDesign,
  InvoiceExport,
  InvoiceExportWithTenantQuery,
} from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { InvoiceDesignValues } from "../queries/billing/designs";
import { DEFAULT_INVOICE_DESIGN, INVOICE_EXPORT_PAGE_SIZE } from "@athena/contracts";
import { pageInvoices } from "../queries/billing/accounts";
import { findInvoiceDesign } from "../queries/billing/designs";
import { toInvoiceDetail } from "./billing";
import { studentErrors } from "./errors";
import { loadFamilyLearners } from "./family";

export function toInvoiceDesign(row: InvoiceDesignValues): InvoiceDesign {
  return {
    layout: row.layout,
    paper_size: row.paperSize,
    receipt_paper_size: row.receiptPaperSize,
    accent_color: row.accentColor,
    paid_color: row.paidColor,
    balance_color: row.balanceColor,
    show_logo: row.showLogo,
    show_contact: row.showContact,
    show_balance: row.showBalance,
    heading: row.heading,
    payment_instructions: row.paymentInstructions,
    footer_note: row.footerNote,
    signature_label: row.signatureLabel,
  };
}

export function designValues(design: InvoiceDesign): InvoiceDesignValues {
  return {
    layout: design.layout,
    paperSize: design.paper_size,
    receiptPaperSize: design.receipt_paper_size,
    accentColor: design.accent_color,
    paidColor: design.paid_color,
    balanceColor: design.balance_color,
    showLogo: design.show_logo,
    showContact: design.show_contact,
    showBalance: design.show_balance,
    heading: design.heading,
    paymentInstructions: design.payment_instructions,
    footerNote: design.footer_note,
    signatureLabel: design.signature_label,
  };
}

export async function loadInvoiceDesign(db: DbClient, tenantId: string, institutionId: string): Promise<InvoiceDesign> {
  const row = await findInvoiceDesign(db, tenantId, institutionId);
  return row
    ? toInvoiceDesign(row)
    : DEFAULT_INVOICE_DESIGN;
}

/** Full invoices plus the school's design, ordered so a printed pile is already sorted by class. */
export async function loadInvoiceExport(db: DbClient, query: InvoiceExportWithTenantQuery): Promise<InvoiceExport> {
  const { rows, total } = await pageInvoices(db, {
    ...query,
    page_size: INVOICE_EXPORT_PAGE_SIZE,
    // Cancelled invoices are only exported when someone asks for them.
    skip_cancelled: query.state === "all" && !query.invoice_id && !query.ids?.length,
  });
  const invoices = rows
    .map(row => toInvoiceDetail(row, query.today))
    .sort((a, b) =>
      (a.learner.class_name ?? "").localeCompare(b.learner.class_name ?? "", undefined, { numeric: true })
      || a.learner.name.localeCompare(b.learner.name));
  return {
    design: await loadInvoiceDesign(db, query.tenant_id, query.institution_id),
    invoices,
    total,
  };
}

/** The invoices of a learner the account may see, and only for those who may see fees. */
export async function loadFamilyInvoiceExport(
  db: DbClient,
  learnerId: string,
  query: FamilyInvoiceExportWithTenantQuery,
): Promise<InvoiceExport> {
  const learner = (await loadFamilyLearners(db, query.tenant_id, query.user_id)).find(item => item.id === learnerId);
  // The same answer for "does not exist", "not yours" and "you may not see fees".
  if (!learner?.can_see_fees || learner.institution_id !== query.institution_id) throw studentErrors.learnerNotFound();

  const result = await loadInvoiceExport(db, {
    tenant_id: query.tenant_id,
    institution_id: query.institution_id,
    today: query.today,
    invoice_id: query.invoice_id,
    learner_id: learnerId,
    state: "all",
    page: 1,
  });
  return {
    ...result,
    // Reasons typed by staff are internal.
    invoices: result.invoices.map(invoice => ({ ...invoice, cancel_reason: null })),
  };
}
