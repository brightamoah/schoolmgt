import { z } from "zod";
import { apiEnvelopeSchema, uuidV7Schema } from "../common";

/** Guardians one list of possible invitations holds. */
export const INVITABLE_LIMIT = 1000;

/** A guardian of the chosen learners, and whether they can be invited to the family page. */
export const invitableGuardianSchema = z.object({
  id: uuidV7Schema,
  name: z.string(),
  email: z.string().nullable(),
  has_access: z.boolean(),
  learners: z.array(z.string()),
});
export type InvitableGuardian = z.infer<typeof invitableGuardianSchema>;
export const invitableGuardiansResponseSchema = apiEnvelopeSchema(z.array(invitableGuardianSchema));
