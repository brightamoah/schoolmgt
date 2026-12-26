import { z } from "zod";
import { newItemsSchema } from "../academic/drafts";
import {
  apiEnvelopeSchema,
  catalogCodeSchema,
  institutionScopeSchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";

/** A boarding or sports house of one institution. */
export const houseSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  code: z.string().min(1),
  name: z.string().min(1),
  is_active: z.boolean(),
  learner_count: z.number().int().nonnegative(),
});

export type House = z.infer<typeof houseSchema>;

export const houseListResponseSchema = apiEnvelopeSchema(z.array(houseSchema));
export const houseResponseSchema = apiEnvelopeSchema(houseSchema);

export type HouseListResponse = z.infer<typeof houseListResponseSchema>;

const houseFields = {
  code: catalogCodeSchema,
  name: z.string().trim().min(1).max(80),
  is_active: z.boolean().default(true),
};

export const houseInputSchema = z.object(houseFields);
export type HouseInput = z.infer<typeof houseInputSchema>;

export const createHouseRequestSchema = z.object({
  institution_id: uuidV7Schema,
  items: newItemsSchema(houseInputSchema),
});
export const createHouseWithTenantRequestSchema = createHouseRequestSchema.extend(tenantScopeSchema.shape);
export const updateHouseWithTenantRequestSchema = z.object({
  ...tenantScopeSchema.shape,
  ...houseFields,
});

/** Internal list query: every house of an institution. */
export const houseListQuerySchema = institutionScopeSchema;
