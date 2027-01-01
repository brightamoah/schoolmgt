import { z } from "zod";
import { apiEnvelopeSchema, uuidV7Schema } from "../common";
import { accountSessionSchema } from "./account";
import { membershipRoleSchema } from "./membership";
import { permissionSchema, withNeededPermissions } from "./permissions";

/** Built-in roles whose permissions a tenant may change: staff roles except the tenant admin. */
export const customisableRoleSchema = membershipRoleSchema.exclude([
  "tenant_admin",
  "guardian",
  "learner",
  "integration",
  "staff",
]);

export type CustomisableRole = z.infer<typeof customisableRoleSchema>;

/** Unique, in catalogue order, and completed with what each permission needs. */
const uniquePermissionsSchema = z
  .array(permissionSchema)
  .max(permissionSchema.options.length)
  .transform(withNeededPermissions);

/** A role the institution created. */
export const customRoleSchema = z.object({
  id: uuidV7Schema,
  name: z.string(),
  description: z.string().nullable(),
  permissions: z.array(permissionSchema),
  member_count: z.number().int().nonnegative(),
  updated_at: z.iso.datetime(),
});

export type CustomRole = z.infer<typeof customRoleSchema>;

/** A built-in role as this institution uses it. */
export const builtInRoleSchema = z.object({
  role: membershipRoleSchema,
  permissions: z.array(permissionSchema),
  /** True when the institution changed the default permissions. */
  customised: z.boolean(),
  /** False for the tenant admin and for roles without staff access. */
  editable: z.boolean(),
  member_count: z.number().int().nonnegative(),
});

export type BuiltInRole = z.infer<typeof builtInRoleSchema>;

export const roleCatalogueSchema = z.object({
  built_in: z.array(builtInRoleSchema),
  custom: z.array(customRoleSchema),
});

export type RoleCatalogue = z.infer<typeof roleCatalogueSchema>;

export const roleCatalogueResponseSchema = apiEnvelopeSchema(roleCatalogueSchema);
export type RoleCatalogueResponse = z.infer<typeof roleCatalogueResponseSchema>;

export const saveCustomRoleRequestSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(240).nullish().transform(value => value || null),
  permissions: uniquePermissionsSchema.refine(values => values.length > 0, {
    message: "Choose at least one permission.",
  }),
});

export type SaveCustomRoleRequest = z.input<typeof saveCustomRoleRequestSchema>;

export const saveCustomRoleWithSessionRequestSchema = saveCustomRoleRequestSchema.extend(accountSessionSchema.shape);
export const customRoleResponseSchema = apiEnvelopeSchema(customRoleSchema);

export const builtInRoleParamsSchema = z.object({ role: customisableRoleSchema });

/** `null` puts the default permissions back. */
export const saveBuiltInRoleRequestSchema = z.object({
  permissions: uniquePermissionsSchema.nullable(),
});

export const saveBuiltInRoleWithSessionRequestSchema = saveBuiltInRoleRequestSchema.extend(accountSessionSchema.shape);

/** The complete set of custom roles a member holds; leaving one out revokes it. */
export const setMemberRolesRequestSchema = z.object({
  roles: z.array(z.object({
    role_id: uuidV7Schema,
    /** Empty for all the schools of this person. */
    institution_ids: z.array(uuidV7Schema).max(200).default([]),
  })).max(20).refine(
    items => new Set(items.map(item => item.role_id)).size === items.length,
    "Choose each role once.",
  ),
});

export const setMemberRolesWithSessionRequestSchema = setMemberRolesRequestSchema.extend(accountSessionSchema.shape);
