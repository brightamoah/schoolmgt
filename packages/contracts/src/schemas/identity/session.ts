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
  /** The schools this person may work with; `null` for every school of the tenant. */
  institution_ids: z.array(uuidV7Schema).nullable(),
  /** What this person may do in each school; null when that is the same everywhere. */
  school_permissions: z.record(uuidV7Schema, z.array(permissionSchema)).nullable().default(null),
  /** The school requires two-step sign-in and this person has not set it up. */
  two_factor_setup_required: z.boolean().default(false),
  expires_at: z.iso.datetime(),
});

export type SessionCheck = z.infer<typeof sessionCheckSchema>;

export const sessionCheckResponseSchema = apiEnvelopeSchema(sessionCheckSchema);
