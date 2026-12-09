import type { ReactNode } from "react";
import type { Action } from "@/auth/permissions";
import { useCan } from "@/auth/useCan";

/**
 * `<Can action="demand.edit">…</Can>` renders children only when the permission map allows it.
 * Pass `anyOf` to allow when at least one action is permitted.
 */
export function Can({
  action,
  anyOf,
  fallback = null,
  children,
}: {
  action?: Action;
  anyOf?: Action[];
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const can = useCan();
  const allowed = action ? can(action) : anyOf ? anyOf.some(can) : false;
  return <>{allowed ? children : fallback}</>;
}

export { Can as PermissionGate };
