import { z } from "zod";
import { apiEnvelopeSchema, uuidV7Schema } from "../common";
import { membershipRoleSchema } from "./membership";
import { permissionSchema } from "./permissions";

export const identityUserSchema = z.object({
  id: uuidV7Schema,
  email: z.email(),
  name: z.string().min(1),
  role: membershipRoleSchema,
  /** Effective permissions: the built-in role as the tenant changed it, plus custom roles. */
  permissions: z.array(permissionSchema),
  tenant_id: uuidV7Schema,
});

export type IdentityUser = z.infer<typeof identityUserSchema>;

export const identityLoginResponseSchema = z.object({
  user: identityUserSchema,
  session_id: uuidV7Schema,
  expires_at: z.iso.datetime(),
});

export type IdentityLoginResponse = z.infer<typeof identityLoginResponseSchema>;

export const sessionParamsSchema = z.object({
  id: uuidV7Schema,
});

export const sessionCheckQuerySchema = z.object({
  tenant_id: uuidV7Schema,
});

/** Live session state used by the portal to re-validate its sealed cookie. */
export const sessionCheckSchema = z.object({
  id: uuidV7Schema,
  tenant_id: uuidV7Schema,
  user_id: uuidV7Schema,
  role: membershipRoleSchema,
  permissions: z.array(permissionSchema),
  /** Runs the whole system and may create schools. */
  is_platform_admin: z.boolean().default(false),
  /** The school requires two-step sign-in and this person has not set it up. */
  two_factor_setup_required: z.boolean().default(false),
  expires_at: z.iso.datetime(),
});

export type SessionCheck = z.infer<typeof sessionCheckSchema>;

export const sessionCheckResponseSchema = apiEnvelopeSchema(sessionCheckSchema);
