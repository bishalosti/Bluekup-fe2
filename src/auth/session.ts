import { create } from "zustand";
import type { Role } from "@/api/types";
import { env } from "@/lib/env";
import * as cognito from "./cognito";
import { decodeJwt, sessionUserFromClaims, type SessionUser } from "./claims";

/**
 * Session state. The role comes only from the JWT `cognito:groups` claim (SRS 2.1).
 */
type Status = "loading" | "signedOut" | "signedIn";

interface SessionState {
  status: Status;
  user: SessionUser | null;
  /** Set when the API answers 403 with a subscription message (spec 5.3). */
  subscriptionExpired: string | null;
  setFromToken: (idToken: string) => SessionUser;
  setSignedOut: () => void;
  setSubscriptionExpired: (message: string | null) => void;
}

export const useSession = create<SessionState>((set) => ({
  status: "loading",
  user: null,
  subscriptionExpired: null,
  setFromToken: (idToken) => {
    const user = sessionUserFromClaims(decodeJwt(idToken));
    if (!user) throw new cognito.AuthError("NoRole", "Your account has no role assigned. Contact your administrator.");
    set({ status: "signedIn", user });
    return user;
  },
  setSignedOut: () => set({ status: "signedOut", user: null, subscriptionExpired: null }),
  setSubscriptionExpired: (message) => set({ subscriptionExpired: message }),
}));

export const useRole = () => useSession((s) => s.user?.role ?? null);
export const useSessionUser = () => useSession((s) => s.user);

/* ---------- Dev-only preview mode ---------- */

const PREVIEW_KEY = "bluekup.previewRole";

const PREVIEW_USERS: Record<Role, SessionUser> = {
  super_admin: { role: "super_admin", name: "Priya Sharma", email: "platform@bluekup.com" },
  admin: { role: "admin", name: "Ramesh Adhikari", email: "admin@example.com", manpowerId: "preview-manpower" },
  super_agency: { role: "super_agency", name: "Sita Gurung", email: "supervisor@example.com", manpowerId: "preview-manpower" },
  agency: { role: "agency", name: "Hari Thapa", email: "agent@example.com", manpowerId: "preview-manpower", agencyId: "preview-agency" },
  company: { role: "company", name: "Ahmed Al-Farsi", email: "hr@example.com", manpowerId: "preview-manpower", companyId: "preview-company" },
};

export function previewSignIn(role: Role) {
  if (!env.previewMode) return;
  sessionStorage.setItem(PREVIEW_KEY, role);
  useSession.setState({ status: "signedIn", user: PREVIEW_USERS[role] });
}

/* ---------- Lifecycle ---------- */

/** Restores a session on load (silent refresh through Cognito). */
export async function restoreSession() {
  if (env.previewMode) {
    const role = sessionStorage.getItem(PREVIEW_KEY) as Role | null;
    if (role && PREVIEW_USERS[role]) useSession.setState({ status: "signedIn", user: PREVIEW_USERS[role] });
    else useSession.getState().setSignedOut();
    return;
  }
  try {
    const token = await cognito.getIdToken();
    if (token) useSession.getState().setFromToken(token);
    else useSession.getState().setSignedOut();
  } catch {
    useSession.getState().setSignedOut();
  }
}

export function signOut() {
  sessionStorage.removeItem(PREVIEW_KEY);
  cognito.signOut();
  useSession.getState().setSignedOut();
}
