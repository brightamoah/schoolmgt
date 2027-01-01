import type { Permission } from "@athena/contracts";
import { hasPermission } from "@athena/contracts";

/** UI-only permission checks; the server enforces the same permissions on every request. */
export function usePermissions() {
  const { user } = useUserSession();

  /** Only people with different roles per school need the school; everybody else may do the same everywhere. */
  const school = user.value?.rolesPerSchool
    ? useCurrentInstitution().current
    : null;

  /** In the school people work on now. */
  function can(permission: Permission): boolean {
    return Boolean(user.value)
      && hasPermission(school?.value?.my_permissions ?? user.value?.permissions ?? [], permission);
  }

  /** For what all schools share: the organisation, email, roles and the audit log. */
  function canEverywhere(permission: Permission): boolean {
    return can(permission) && !user.value?.someSchools;
  }

  return { can, canEverywhere };
}
