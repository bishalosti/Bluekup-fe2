import { Suspense, lazy, type ComponentType } from "react";
import { createBrowserRouter, Outlet, type RouteObject } from "react-router";
import type { ApplicantDetail, DemandDetail, Manpower } from "@/api/types";
import { keys } from "@/api/keys";
import type { Action } from "@/auth/permissions";
import { useRole } from "@/auth/session";
import { AppShell } from "@/components/layout/AppShell";
import type { CrumbContext, RouteHandle } from "@/components/layout/Breadcrumbs";
import { NotFoundState } from "@/components/shared/States";
import { RedirectIfSignedIn, RequireAction, RequireAuth } from "./guards";
import { RouteError } from "./RouteError";

/** Lazy feature page (default export), guarded by a permission-map action. */
function guardedPage(action: Action, load: () => Promise<{ default: ComponentType }>): Pick<RouteObject, "lazy"> {
  return {
    lazy: async () => {
      const Page = (await load()).default;
      return {
        Component: () => (
          <RequireAction action={action}>
            <Page />
          </RequireAction>
        ),
      };
    },
  };
}

type PageModule = { default: ComponentType };

/**
 * One URL, two experiences: Company gets its portal page, everyone else the staff page (spec 6.9).
 * Each side is its own lazy chunk, so Company never downloads staff screens and the reverse.
 */
function byRole(company: () => Promise<PageModule>, staff: () => Promise<PageModule>): () => Promise<PageModule> {
  const Company = lazy(company);
  const Staff = lazy(staff);
  function RoleSplit() {
    const role = useRole();
    return <Suspense fallback={null}>{role === "company" ? <Company /> : <Staff />}</Suspense>;
  }
  return async () => ({ default: RoleSplit });
}

const authPage = (load: () => Promise<{ default: ComponentType }>): Pick<RouteObject, "lazy"> => ({
  lazy: async () => {
    const Page = (await load()).default;
    return {
      Component: () => (
        <RedirectIfSignedIn>
          <Page />
        </RedirectIfSignedIn>
      ),
    };
  },
});

/* Breadcrumb labels for detail routes come from cached data, never the UUID (spec 10 #3). */
const applicantCrumb = ({ params, qc, role }: CrumbContext) => {
  const a = qc.getQueryData<ApplicantDetail>(keys.applicant(params.applicantId ?? ""));
  const name = [a?.personal.first_name, a?.personal.last_name].filter(Boolean).join(" ");
  return name || (role === "company" ? "Candidate" : "Applicant");
};
const demandCrumb = ({ params, qc }: CrumbContext) =>
  qc.getQueryData<DemandDetail>(keys.demand(params.demandId ?? ""))?.title || "Demand";
const tenantCrumb = ({ params, qc }: CrumbContext) =>
  qc.getQueryData<Manpower[]>(keys.tenants())?.find((t) => t.manpower_id === params.tenantId)?.name || "Tenant";

const h = (crumb: RouteHandle["crumb"]): RouteHandle => ({ crumb });

const routes: RouteObject[] = [
  { path: "/sign-in", ...authPage(() => import("@/pages/auth/SignIn")) },
  { path: "/forgot-password", ...authPage(() => import("@/pages/auth/ForgotPassword")) },
  { path: "/new-password", lazy: async () => ({ Component: (await import("@/pages/auth/NewPassword")).default }) },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          {
            path: "/",
            errorElement: <RouteError />,
            handle: h(({ role }) => (role === "super_admin" ? "Platform overview" : "Home")),
            children: [
              {
                index: true,
                ...guardedPage(
                  "page.home",
                  byRole(
                    () => import("@/features/company/CompanyHome"),
                    () => import("@/features/home/HomeIndex"),
                  ),
                ),
              },

              {
                path: "applicants",
                handle: h(({ role }) => (role === "company" ? "Candidates" : "Applicants")),
                element: <Outlet />,
                children: [
                  {
                    index: true,
                    ...guardedPage(
                      "page.applicants",
                      byRole(
                        () => import("@/features/company/CompanyCandidates"),
                        () => import("@/features/applicants/ApplicantsList"),
                      ),
                    ),
                  },
                  { path: "new", handle: h("New applicant"), ...guardedPage("applicant.create", () => import("@/features/applicants/intake/NewApplicant")) },
                  {
                    path: ":applicantId",
                    handle: h(applicantCrumb),
                    // Company: guarded to its own demands' candidates (F18) inside CandidatePage.
                    ...guardedPage(
                      "applicant.view",
                      byRole(
                        () => import("@/features/company/CandidatePage"),
                        () => import("@/features/applicants/profile/ApplicantProfile"),
                      ),
                    ),
                  },
                ],
              },
              {
                path: "demands",
                handle: h(({ role }) => (role === "company" ? "My demands" : "Demands")),
                children: [
                  {
                    index: true,
                    ...guardedPage(
                      "page.demands",
                      byRole(
                        () => import("@/features/company/CompanyDemands"),
                        () => import("@/features/demands/DemandsList"),
                      ),
                    ),
                  },
                  { path: "new", handle: h("New demand"), ...guardedPage("demand.create", () => import("@/features/demands/form/DemandForm")) },
                  {
                    path: ":demandId",
                    handle: h(demandCrumb),
                    children: [
                      {
                        index: true,
                        ...guardedPage(
                          "demand.view",
                          byRole(
                            () => import("@/features/company/CompanyDemandPage"),
                            () => import("@/features/demands/page/DemandPage"),
                          ),
                        ),
                      },
                      { path: "edit", handle: h("Edit"), ...guardedPage("demand.edit", () => import("@/features/demands/form/DemandForm")) },
                    ],
                  },
                ],
              },
              { path: "pipeline", handle: h("Pipeline"), ...guardedPage("page.pipeline", () => import("@/features/demands/PipelinePage")) },
              { path: "calendar", handle: h("Calendar"), ...guardedPage("page.calendar", () => import("@/features/calendar/CalendarPage")) },
              { path: "reports", handle: h("Reports"), ...guardedPage("page.reports", () => import("@/features/reports/ReportsPage")) },
              { path: "insights", handle: h("Insights"), ...guardedPage("page.insights", () => import("@/features/insights/InsightsPage")) },

              { path: "companies", handle: h("Companies"), ...guardedPage("page.companies", () => import("@/features/setup/CompaniesPage")) },
              { path: "agencies", handle: h("Agencies"), ...guardedPage("page.agencies", () => import("@/features/setup/AgenciesPage")) },
              { path: "positions", handle: h("Positions"), ...guardedPage("page.positions", () => import("@/features/setup/PositionsPage")) },
              { path: "users", handle: h("Users"), ...guardedPage("page.users", () => import("@/features/setup/UsersPage")) },
              { path: "settings", handle: h("Settings"), ...guardedPage("page.settings", () => import("@/features/setup/SettingsPage")) },

              {
                path: "tenants",
                handle: h("Tenants"),
                children: [
                  { index: true, ...guardedPage("page.tenants", () => import("@/features/platform/TenantsPage")) },
                  { path: "new", handle: h("New tenant"), ...guardedPage("tenant.create", () => import("@/features/platform/NewTenantPage")) },
                  { path: ":tenantId", handle: h(tenantCrumb), ...guardedPage("page.tenants", () => import("@/features/platform/TenantPage")) },
                ],
              },
              { path: "cv-templates", handle: h("CV templates"), ...guardedPage("page.cvTemplates", () => import("@/features/platform/CvTemplatesPage")) },

              { path: "profile", handle: h("Profile"), ...guardedPage("page.profile", () => import("@/features/profile/ProfilePage")) },
              // Dev-only component gallery; tree-shaken from production builds.
              ...(import.meta.env.DEV
                ? [{ path: "dev/components", handle: h("Components"), lazy: async () => ({ Component: (await import("@/pages/dev/ComponentGallery")).default }) }]
                : []),
              { path: "*", handle: h("Not found"), element: <NotFoundState /> },
            ],
          },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
