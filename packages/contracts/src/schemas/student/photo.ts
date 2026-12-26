import { z } from "zod";
import { apiEnvelopeSchema, tenantScopeSchema } from "../common";
import { imageRefSchema } from "../system/files";
import { familyScopeSchema } from "./family";

export const PHOTO_MAX_BYTES = 256 * 1024;

/** All the database stores about a learner's photo. */
export const learnerPhotoRefSchema = imageRefSchema("learners");

export const learnerPhotoQuerySchema = tenantScopeSchema;
export const familyPhotoQuerySchema = familyScopeSchema;

export const learnerPhotoResponseSchema = apiEnvelopeSchema(z.object({
  photo_version: z.string().nullable(),
}));
export type LearnerPhotoResponse = z.infer<typeof learnerPhotoResponseSchema>;
