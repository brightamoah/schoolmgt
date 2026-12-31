import { z } from "zod";
import { invitationListResponseSchema } from "../identity/people";
import { mailProgressSchema } from "../notification/mail";

/** The invitations with how their emails are doing, by invitation id. Empty when that could not be loaded. */
export const invitationListWithMailResponseSchema = invitationListResponseSchema.extend({
  mail: z.record(z.string(), mailProgressSchema),
});
export type InvitationListWithMailResponse = z.infer<typeof invitationListWithMailResponseSchema>;
