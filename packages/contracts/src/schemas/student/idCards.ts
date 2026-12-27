import { z } from "zod";
import { apiEnvelopeSchema, isoDateSchema, uuidV7Schema } from "../common";
import { residencySchema } from "./learners";

/** Cards on one print page: photos of more would take too long to load. */
export const ID_CARD_PAGE_SIZE = 60;

export const idCardLearnerSchema = z.object({
  id: uuidV7Schema,
  name: z.string(),
  admission_number: z.string(),
  class_name: z.string().nullable(),
  date_of_birth: isoDateSchema.nullable(),
  residency: residencySchema,
  house_name: z.string().nullable(),
  photo_version: z.string().nullable(),
  /** Who to call when the card or the learner is found. */
  contact_phone: z.string().nullable(),
});
export type IdCardLearner = z.infer<typeof idCardLearnerSchema>;

export const idCardPageSchema = z.object({
  learners: z.array(idCardLearnerSchema),
  total: z.number().int().nonnegative(),
  /** Chosen learners without a photo, so the school can add them before printing. */
  without_photo: z.number().int().nonnegative(),
  /** The last day of the current academic year: how long a card is normally valid. */
  valid_until: isoDateSchema.nullable(),
});
export type IdCardPage = z.infer<typeof idCardPageSchema>;
export const idCardResponseSchema = apiEnvelopeSchema(idCardPageSchema);
