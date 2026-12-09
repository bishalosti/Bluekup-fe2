import type { Role } from "@/api/types";

/**
 * The single permission map (spec 5.2). Every button, menu item, route guard and query uses `can()`.
 *
 * Values:
 *  - true   the role may do it
 *  - "own"  the role may do it within its own scope only (own agency files, own tenant profile)
 *  - absent the role may not do it, so the UI must not render it and must not call the endpoint
 *
 * Three groups of actions:
 *  1. SPEC ACTIONS: copied from spec section 5.2.
 *  2. READ ACTIONS: from the SRS endpoint matrix (section 3). They gate queries so the app never
 *     makes a call that returns 403 (spec 4.1 "No forbidden calls").
 *  3. PAGES: the navigation table in spec 5.1. Sidebar items and route guards both read these.
 */
type Grant = true | "own";
type Grants = Partial<Record<Role, Grant>>;

const STAFF: Grants = { admin: true, super_agency: true, agency: true };
const TENANT_USERS: Grants = { admin: true, super_agency: true, agency: true, company: true };

export const PERMISSIONS = {
  /* ---------- 1. Spec 5.2 ---------- */
  "applicant.create": STAFF,
  // Company: own demands only. Needs backend B1 to be enforced by the API too.
  "applicant.view": TENANT_USERS,
  "applicant.edit": STAFF,
  "applicant.delete": STAFF,
  // Cancel uses PATCH /applicants/{id} { personal: { cancelled, cancelled_remarks } }, as the old app does (F16).
  "applicant.cancel": STAFF,
  "applicant.custody": STAFF,
  "applicant.documents.upload": { admin: true, super_agency: true, agency: "own" },
  "applicant.files.delete": { admin: true, super_agency: true, agency: "own" },
  "applicant.cv.build": TENANT_USERS,
  "application.add": STAFF,
  "application.edit": STAFF,
  "application.selection": TENANT_USERS,
  "application.payment": { super_admin: true, admin: true },
  "demand.create": { admin: true },
  // Agency edit rights follow the current API. Business to confirm (spec Q2, B7).
  "demand.edit": { admin: true, agency: true },
  "demand.assignApplicants": STAFF,
  "demand.cancel": { admin: true, agency: true },
  "demand.delete": { admin: true },
  "demand.positions.manage": { admin: true },
  "demand.email.send": { admin: true },
  "demand.email.logs": { admin: true },
  "company.manage": { admin: true },
  "agency.manage": { admin: true },
  "position.manage": { admin: true },
  "user.manage": { admin: true },
  "tenant.manage": { super_admin: true, admin: "own" },
  // Spec: recommend Super Admin only (API change B8). Admin stays off until the business decides.
  "subscription.extend": { super_admin: true },
  "cvTemplate.manage": { super_admin: true },
  // Super Admin "Yes*" needs a tenant picker or platform endpoints (spec 9, B10).
  "events.view": { super_admin: true, ...STAFF },
  "analytics.view": { super_admin: true, ...STAFF },

  /* ---------- 2. Read actions (SRS section 3) ---------- */
  "me.view": { super_admin: true, ...TENANT_USERS },
  "tenant.view": TENANT_USERS, // GET /manpowers/{own id}
  "tenant.list": { super_admin: true }, // GET /manpowers
  "tenant.create": { super_admin: true },
  "tenant.delete": { super_admin: true },
  "cvTemplate.view": { super_admin: true, ...TENANT_USERS },
  // Company and Super Admin dashboards return zeros. They get their own home screens (spec 6.9, 6.14).
  "dashboard.view": STAFF,
  "nationality.list": TENANT_USERS,
  "company.list": TENANT_USERS,
  "agency.list": TENANT_USERS,
  "position.list": TENANT_USERS,
  "user.list": TENANT_USERS,
  "demand.view": TENANT_USERS,
  "applicant.search": STAFF, // POST /applicants/searches and /report
  "applicant.scan": STAFF, // POST /scan

  /* ---------- 3. Pages: navigation and route guards (spec 5.1) ---------- */
  "page.home": { super_admin: true, ...TENANT_USERS },
  "page.applicants": TENANT_USERS, // Company sees "Candidates" (own demands only)
  "page.demands": TENANT_USERS,
  "page.pipeline": STAFF,
  "page.calendar": STAFF,
  "page.reports": STAFF,
  "page.insights": STAFF,
  "page.companies": STAFF, // Super Agency and Agency: view only
  "page.agencies": { admin: true, super_agency: true }, // Super Agency: view only
  "page.positions": { admin: true, super_agency: true }, // Super Agency: view only
  "page.users": { admin: true },
  "page.settings": { admin: true },
  "page.tenants": { super_admin: true },
  "page.cvTemplates": { super_admin: true },
  // Platform users: hidden until the API exists (spec 6.14, B10)
  "page.platformUsers": {},
  "page.profile": { super_admin: true, ...TENANT_USERS },
} as const satisfies Record<string, Grants>;

export type Action = keyof typeof PERMISSIONS;

export function grantOf(role: Role | null | undefined, action: Action): Grant | undefined {
  if (!role) return undefined;
  return (PERMISSIONS[action] as Grants)[role];
}

/** True when the role may perform the action in at least some scope. */
export function can(role: Role | null | undefined, action: Action): boolean {
  return grantOf(role, action) !== undefined;
}

/** True when the role's grant is limited to its own scope (e.g. own agency files). */
export function isOwnScoped(role: Role | null | undefined, action: Action): boolean {
  return grantOf(role, action) === "own";
}

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  super_agency: "Super Agency",
  agency: "Agency",
  company: "Company",
};
