import type { InvoiceExportPage } from "@athena/contracts";
import { familyInvoiceExportQuerySchema, idParamsSchema, invoiceExportResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Family"],
    summary: "List learner fee invoices",
  },
});

/** Invoices to print, for the guardians who may see this learner's fees. */
export default defineHandler(async (event): Promise<{ data: InvoiceExportPage }> => {
  const session = await requireAuthenticatedSession(event);
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, familyInvoiceExportQuerySchema.parse);
  const institution = await requireFamilyInstitution(event, session.tenant.id, session.user.id, id);

  const { data } = await studentRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: `family/learners/${encodeId(id)}/invoices`,
      query: {
        ...query,
        user_id: session.user.id,
        institution_id: institution.id,
        today: schoolToday(institution),
      },
    },
    payload => invoiceExportResponseSchema.parse(payload),
  );
  return {
    data: { ...data, institution },
  };
});
