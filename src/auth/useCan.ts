import { useCallback } from "react";
import { can, isOwnScoped, type Action } from "./permissions";
import { useRole } from "./session";

/** `const can = useCan(); can("demand.edit")` */
export function useCan() {
  const role = useRole();
  return useCallback((action: Action) => can(role, action), [role]);
}

export function useCanOwnScoped() {
  const role = useRole();
  return useCallback((action: Action) => isOwnScoped(role, action), [role]);
}
