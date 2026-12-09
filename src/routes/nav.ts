import {
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  FileCode2,
  FileSearch,
  Home,
  KanbanSquare,
  Landmark,
  Network,
  Settings,
  Tags,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/api/types";
import type { Action } from "@/auth/permissions";

export type NavGroup = "work" | "insights" | "setup" | "platform";

export interface NavItem {
  to: string;
  /** Label may change by role (Company sees "Candidates"). */
  label: string | ((role: Role) => string);
  icon: LucideIcon;
  group: NavGroup;
  action: Action;
  /** Match nested paths (e.g. /applicants/123). */
  end?: boolean;
}

/** Navigation per role, spec 5.1. Visibility comes from the permission map (`page.*`). */
export const NAV_ITEMS: NavItem[] = [
  { to: "/", label: (r) => (r === "super_admin" ? "Platform overview" : "Home"), icon: Home, group: "work", action: "page.home", end: true },
  { to: "/applicants", label: (r) => (r === "company" ? "Candidates" : "Applicants"), icon: UsersRound, group: "work", action: "page.applicants" },
  { to: "/demands", label: (r) => (r === "company" ? "My demands" : "Demands"), icon: Briefcase, group: "work", action: "page.demands" },
  { to: "/pipeline", label: "Pipeline", icon: KanbanSquare, group: "work", action: "page.pipeline" },
  { to: "/calendar", label: "Calendar", icon: CalendarDays, group: "work", action: "page.calendar" },

  { to: "/tenants", label: "Tenants", icon: Landmark, group: "platform", action: "page.tenants" },
  { to: "/cv-templates", label: "CV templates", icon: FileCode2, group: "platform", action: "page.cvTemplates" },

  { to: "/reports", label: "Reports", icon: FileSearch, group: "insights", action: "page.reports" },
  { to: "/insights", label: "Insights", icon: BarChart3, group: "insights", action: "page.insights" },

  { to: "/companies", label: "Companies", icon: Building2, group: "setup", action: "page.companies" },
  { to: "/agencies", label: "Agencies", icon: Network, group: "setup", action: "page.agencies" },
  { to: "/positions", label: "Positions", icon: Tags, group: "setup", action: "page.positions" },
  { to: "/users", label: "Users", icon: Users, group: "setup", action: "page.users" },
  { to: "/settings", label: "Settings", icon: Settings, group: "setup", action: "page.settings" },
];

export const NAV_GROUP_LABELS: Record<NavGroup, string> = {
  work: "Work",
  platform: "Platform",
  insights: "Insights",
  setup: "Setup",
};

export const NAV_GROUP_ORDER: NavGroup[] = ["work", "platform", "insights", "setup"];

export const navLabel = (item: NavItem, role: Role) => (typeof item.label === "function" ? item.label(role) : item.label);
