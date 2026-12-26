import { z } from "zod";
import { apiEnvelopeSchema, uuidV7Schema } from "../common";
import { accountSessionSchema } from "./account";
import { identityLoginResponseSchema } from "./session";

/** A six-digit app code or a recovery code such as `ABCDE-FGHJK`; spaces and case are ignored. */
export const signInCodeSchema = z
  .string()
  .max(32)
  .transform(value => value.replace(/[\s-]/g, "").toUpperCase())
  .pipe(z.string().regex(/^(?:\d{6}|[A-Z2-9]{10})$/, "Enter the six-digit code or a recovery code."));

const currentPassword = z.string().min(1).max(256);

/** Signing in either finishes, or asks for the second step. */
export const identityLoginResultSchema = z.union([
  identityLoginResponseSchema,
  z.object({
    two_factor_required: z.literal(true),
    challenge: z.string().min(20).max(512),
  }),
]);
export type IdentityLoginResult = z.infer<typeof identityLoginResultSchema>;

export const verifySignInRequestSchema = z.object({
  challenge: z.string().min(20).max(512),
  code: signInCodeSchema,
});
export const verifySignInWithTenantRequestSchema = verifySignInRequestSchema.extend({ tenant_id: uuidV7Schema });

export const twoFactorStatusSchema = z.object({
  enabled: z.boolean(),
  /** False while the server has no encryption key for the secrets. */
  available: z.boolean(),
  recovery_codes_left: z.number().int().nonnegative(),
});
export type TwoFactorStatus = z.infer<typeof twoFactorStatusSchema>;
export const twoFactorStatusResponseSchema = apiEnvelopeSchema(twoFactorStatusSchema);

export const startTwoFactorRequestSchema = z.object({ current_password: currentPassword });
export const startTwoFactorWithSessionRequestSchema = startTwoFactorRequestSchema.extend({
  ...accountSessionSchema.shape,
  /** The name shown in the authenticator app. */
  issuer: z.string().trim().min(1).max(120),
});
export const startTwoFactorResponseSchema = apiEnvelopeSchema(z.object({
  secret: z.string(),
  uri: z.string(),
}));
export type TwoFactorSetup = z.infer<typeof startTwoFactorResponseSchema>["data"];

export const confirmTwoFactorRequestSchema = z.object({ code: signInCodeSchema });
export const confirmTwoFactorWithSessionRequestSchema = confirmTwoFactorRequestSchema.extend(accountSessionSchema.shape);
/** Shown once; only hashes are stored. */
export const recoveryCodesResponseSchema = apiEnvelopeSchema(z.object({
  recovery_codes: z.array(z.string()),
}));
export type RecoveryCodesResponse = z.infer<typeof recoveryCodesResponseSchema>;

/** Turning it off, or replacing the recovery codes, needs the password and a code. */
export const secureTwoFactorRequestSchema = z.object({ current_password: currentPassword, code: signInCodeSchema });
export const secureTwoFactorWithSessionRequestSchema = secureTwoFactorRequestSchema.extend(accountSessionSchema.shape);
