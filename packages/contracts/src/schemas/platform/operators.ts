import { z } from "zod";
import { apiEnvelopeSchema, appUrlSchema, emailSchema, passwordSchema, uuidV7Schema } from "../common";
import { signInCodeSchema } from "../identity/twoFactor";

/** Identifies the signed-in operator to identity. The portal takes it from its sealed cookie, never the browser. */
export const consoleSessionSchema = z.object({ session_id: uuidV7Schema });
export type ConsoleSession = z.infer<typeof consoleSessionSchema>;

/** Mirrors `platform.operator_role`. */
export const operatorRoleSchema = z.enum(["owner", "member"]);
export type OperatorRole = z.infer<typeof operatorRoleSchema>;

export const operatorSchema = z.object({
  id: uuidV7Schema,
  name: z.string(),
  email: z.email(),
  role: operatorRoleSchema,
});
export type Operator = z.infer<typeof operatorSchema>;

export const operatorLoginRequestSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(256),
});

/** A right password is never enough: a code follows, and the first time an authenticator app is set up. */
export const operatorChallengeResponseSchema = apiEnvelopeSchema(z.object({
  challenge: z.string().min(20).max(512),
  setup: z.object({
    secret: z.string(),
    uri: z.string(),
  }).nullable(),
}));
export type OperatorChallenge = z.infer<typeof operatorChallengeResponseSchema>["data"];

export const operatorVerifyRequestSchema = z.object({
  challenge: z.string().min(20).max(512),
  code: signInCodeSchema,
});

const signedInFields = {
  operator: operatorSchema,
  /** Shown once, after setting up the authenticator app; otherwise null. */
  recovery_codes: z.array(z.string()).nullable(),
};
/** Internal: the session id goes into the portal's sealed cookie, never to the browser's scripts. */
export const operatorSessionStartedResponseSchema = apiEnvelopeSchema(z.object({
  ...signedInFields,
  session_id: uuidV7Schema,
}));
export const operatorSignedInResponseSchema = apiEnvelopeSchema(z.object(signedInFields));
export type OperatorSignedInResponse = z.infer<typeof operatorSignedInResponseSchema>;

export const operatorResponseSchema = apiEnvelopeSchema(operatorSchema);

export const operatorForgotPasswordRequestSchema = z.object({ email: emailSchema });
export const operatorForgotPasswordWithUrlRequestSchema = operatorForgotPasswordRequestSchema.extend({
  app_url: appUrlSchema,
});
export const operatorResetPasswordRequestSchema = z.object({
  token: z.string().min(20).max(512),
  password: passwordSchema,
});

export const teamMemberSchema = operatorSchema.extend({
  /** False until the person chose a password and set up their authenticator app. */
  ready: z.boolean(),
  last_login_at: z.iso.datetime().nullable(),
  created_at: z.iso.datetime(),
});
export type TeamMember = z.infer<typeof teamMemberSchema>;
export const teamResponseSchema = apiEnvelopeSchema(z.array(teamMemberSchema));
export type TeamResponse = z.infer<typeof teamResponseSchema>;

/** Every change to who gets in needs a fresh code, so an open or stolen session is not enough. */
const confirmation = { code: signInCodeSchema };

export const addTeamMemberRequestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: emailSchema,
  role: operatorRoleSchema,
  ...confirmation,
});
export type AddTeamMemberRequest = z.infer<typeof addTeamMemberRequestSchema>;
export const addTeamMemberWithSessionRequestSchema = addTeamMemberRequestSchema.extend({
  ...consoleSessionSchema.shape,
  app_url: appUrlSchema,
});

export const updateTeamMemberRequestSchema = z.object({ role: operatorRoleSchema, ...confirmation });
export const updateTeamMemberWithSessionRequestSchema = updateTeamMemberRequestSchema.extend(consoleSessionSchema.shape);

export const removeTeamMemberRequestSchema = z.object(confirmation);
export const removeTeamMemberWithSessionRequestSchema = removeTeamMemberRequestSchema.extend(consoleSessionSchema.shape);

export const inviteTeamMemberWithSessionRequestSchema = consoleSessionSchema.extend({ app_url: appUrlSchema });

export const teamMemberChangedResponseSchema = apiEnvelopeSchema(teamMemberSchema).extend({
  /** Internal: the portal turns it into the right message. Null when no email was due. */
  invitation_sent: z.boolean().nullable(),
});
export type TeamMemberChangedResponse = z.infer<typeof teamMemberChangedResponseSchema>;
