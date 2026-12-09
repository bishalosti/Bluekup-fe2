import { ROLES, type Role } from "@/api/types";

/** Priority order from SRS 2.1: first matching group wins. */
const ROLE_PRIORITY: Role[] = ["super_admin", "admin", "super_agency", "agency", "company"];

export interface TokenClaims {
  sub?: string;
  exp?: number;
  email?: string;
  name?: string;
  phone_number?: string;
  "cognito:groups"?: string[];
  "custom:ManpowerId"?: string;
  "custom:AgencyId"?: string;
  "custom:CompanyId"?: string;
  [key: string]: unknown;
}

export function roleFromGroups(groups: unknown): Role | null {
  const list = Array.isArray(groups) ? groups.map(String) : [];
  return ROLE_PRIORITY.find((r) => list.includes(r)) ?? null;
}

export function isRole(v: unknown): v is Role {
  return typeof v === "string" && (ROLES as readonly string[]).includes(v);
}

/** Decodes a JWT payload without verifying it (verification is the backend's job). */
export function decodeJwt(token: string): TokenClaims {
  const part = token.split(".")[1];
  if (!part) return {};
  const json = atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="));
  try {
    return JSON.parse(decodeURIComponent(escape(json))) as TokenClaims;
  } catch {
    return JSON.parse(json) as TokenClaims;
  }
}

export interface SessionUser {
  role: Role;
  name: string;
  email: string;
  phone?: string;
  manpowerId?: string;
  agencyId?: string;
  companyId?: string;
}

export function sessionUserFromClaims(claims: TokenClaims): SessionUser | null {
  const role = roleFromGroups(claims["cognito:groups"]);
  if (!role) return null;
  return {
    role,
    name: claims.name || claims.email || "",
    email: claims.email || "",
    phone: claims.phone_number,
    manpowerId: claims["custom:ManpowerId"],
    agencyId: claims["custom:AgencyId"],
    companyId: claims["custom:CompanyId"],
  };
}
