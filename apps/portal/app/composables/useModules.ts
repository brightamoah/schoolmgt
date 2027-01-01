import type { ModuleKey } from "@athena/contracts";
import { hasModule } from "@athena/contracts";

/**
 * Which parts of the system the school people work on uses. UI only: the server refuses the rest. Families and
 * visitors do not load the schools, and are told by the server.
 */
export function useModules() {
  const { can } = usePermissions();
  const schools = can("academics.view")
    ? useCurrentInstitution()
    : null;

  function uses(key: ModuleKey): boolean {
    return hasModule(schools?.current.value, key);
  }

  /** For what all schools share, such as roles. */
  function usedAnywhere(key: ModuleKey): boolean {
    const list = schools?.institutions.value ?? [];
    return list.length === 0 || list.some(item => hasModule(item, key));
  }

  return { uses, usedAnywhere };
}
