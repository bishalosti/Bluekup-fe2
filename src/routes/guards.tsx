import type { ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { can, type Action } from "@/auth/permissions";
import { useSession } from "@/auth/session";
import { NoAccess } from "@/components/shared/States";
import { SubscriptionExpired } from "@/components/shared/SubscriptionExpired";
import { BrandMark } from "@/components/layout/Brand";

/** Signed-in area. Unauthenticated users go to sign-in with a return URL (spec 5.3). */
export function RequireAuth() {
  const status = useSession((s) => s.status);
  const expired = useSession((s) => s.subscriptionExpired);
  const location = useLocation();

  if (status === "loading") return <Splash />;
  if (status === "signedOut") {
    const returnTo = location.pathname + location.search;
    const qs = returnTo && returnTo !== "/" ? `?returnTo=${encodeURIComponent(returnTo)}` : "";
    return <Navigate to={`/sign-in${qs}`} replace />;
  }
  if (expired) return <SubscriptionExpired message={expired} />;
  return <Outlet />;
}

/** Auth screens: signed-in users go back to where they came from. */
export function RedirectIfSignedIn({ children }: { children: ReactNode }) {
  const status = useSession((s) => s.status);
  const location = useLocation();
  if (status === "loading") return <Splash />;
  if (status === "signedIn") return <Navigate to={safeReturnTo(new URLSearchParams(location.search).get("returnTo"))} replace />;
  return <>{children}</>;
}

/** Route guard: each route declares the action it needs; otherwise a friendly No access page (spec 5.3). */
export function RequireAction({ action, children }: { action: Action; children: ReactNode }) {
  const role = useSession((s) => s.user?.role ?? null);
  if (!can(role, action)) return <NoAccess />;
  return <>{children}</>;
}

/** Only allow same-app paths as return targets. */
export function safeReturnTo(value: string | null | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

export function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center bg-background" aria-busy aria-label="Loading">
      <div className="flex flex-col items-center gap-4 animate-in fade-in-0 duration-500">
        <BrandMark collapsed className="animate-pulse" />
      </div>
    </div>
  );
}
