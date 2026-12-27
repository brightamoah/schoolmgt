import { ID_CARD_PAGE_SIZE, idCardResponseSchema, idCardWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { findActiveYear } from "../../../../../queries/academic/years";
import { countIdCards, listIdCards } from "../../../../../queries/student/idCards";
import { getDatabase } from "../../../../../utils/db";
import { photoVersion } from "../../../../../utils/photos";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Student ID cards",
    description: "What goes on the ID cards of a class, some levels, the whole school or chosen learners.",
    operationId: "listIdCards",
    responses: {
      200: { description: "One page of cards" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, idCardWithTenantQuerySchema.parse);
  const { tenant_id: tenantId, institution_id: institutionId } = query;

  const { rows, counts, year } = await withTenant(getDatabase(event), tenantId, async tx => ({
    counts: await countIdCards(tx, query),
    rows: await listIdCards(tx, query, {
      limit: query.preview
        ? 1
        : ID_CARD_PAGE_SIZE,
      offset: query.preview
        ? 0
        : (query.page - 1) * ID_CARD_PAGE_SIZE,
      photosFirst: query.preview,
    }),
    year: await findActiveYear(tx, tenantId, institutionId),
  }));

  return idCardResponseSchema.parse({
    data: {
      learners: rows.map(row => ({
        id: row.id,
        name: [row.firstName, row.middleName, row.lastName].filter(Boolean).join(" "),
        admission_number: row.admissionNumber,
        class_name: row.enrolments[0]?.classGroup?.name ?? null,
        date_of_birth: row.dateOfBirth,
        residency: row.residency,
        house_name: row.house?.name ?? null,
        photo_version: photoVersion(row.photoRef),
        contact_phone: row.guardianLinks[0]?.guardian?.phone ?? null,
      })),
      total: counts.total,
      without_photo: counts.withoutPhoto,
      valid_until: year?.endsOn ?? null,
    },
  });
});
