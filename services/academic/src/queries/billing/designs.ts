import type { DbClient } from "@athena/database";
import { invoiceDesigns } from "@athena/database";

export type InvoiceDesignValues = Pick<
  typeof invoiceDesigns.$inferSelect,
  | "layout"
  | "paperSize"
  | "receiptPaperSize"
  | "accentColor"
  | "paidColor"
  | "balanceColor"
  | "showLogo"
  | "showContact"
  | "showBalance"
  | "heading"
  | "paymentInstructions"
  | "footerNote"
  | "signatureLabel"
>;

export async function findInvoiceDesign(db: DbClient, tenantId: string, institutionId: string) {
  const row = await db.query.invoiceDesigns.findFirst({
    where: { tenantId, institutionId },
  });
  return row ?? null;
}

export async function upsertInvoiceDesign(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  values: InvoiceDesignValues,
) {
  const [row] = await db
    .insert(invoiceDesigns)
    .values({ tenantId, institutionId, ...values })
    .onConflictDoUpdate({
      target: [invoiceDesigns.tenantId, invoiceDesigns.institutionId],
      set: {
        ...values,
        updatedAt: new Date(),
      },
    })
    .returning();
  return row!;
}
