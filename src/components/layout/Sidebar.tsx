import { NavLink } from "react-router";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useOwnManpower } from "@/api/queries";
import { can, ROLE_LABELS } from "@/auth/permissions";
import { useRole } from "@/auth/session";
import { Tooltip } from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import { NAV_GROUP_LABELS, NAV_GROUP_ORDER, NAV_ITEMS, navLabel } from "@/routes/nav";
import { usePrefs } from "@/stores/prefs";
import { cn } from "@/lib/utils";
import { BrandMark } from "./Brand";

/** Collapsible left sidebar with role-based navigation grouped as Work / Setup / Insights (spec 2.3). */
export function Sidebar({ mobile, onNavigate }: { mobile?: boolean; onNavigate?: () => void }) {
  const role = useRole();
  const collapsedPref = usePrefs((s) => s.sidebarCollapsed);
  const toggle = usePrefs((s) => s.toggleSidebar);
  const collapsed = !mobile && collapsedPref;

  if (!role) return null;
  const items = NAV_ITEMS.filter((i) => can(role, i.action));

  return (
    <aside
      className={cn(
        "flex h-full flex-col bg-sidebar text-sidebar-foreground",
        !mobile && "border-r transition-[width] duration-200 ease-out",
        !mobile && (collapsed ? "w-[64px]" : "w-[244px]"),
        mobile && "w-full",
      )}
    >
      <div className={cn("flex h-14 shrink-0 items-center", collapsed ? "justify-center" : "px-5")}>
        <BrandMark collapsed={collapsed} />
      </div>

      <nav aria-label="Main" className="flex-1 space-y-4 overflow-y-auto px-3 pt-2 pb-3">
        {NAV_GROUP_ORDER.map((group) => {
          const groupItems = items.filter((i) => i.group === group);
          if (!groupItems.length) return null;
          return (
            <div key={group} className="space-y-0.5">
              {!collapsed && (
                <p className="px-2.5 pt-1 pb-1.5 text-[11px] font-medium tracking-[0.06em] text-muted-foreground/80 uppercase">{NAV_GROUP_LABELS[group]}</p>
              )}
              {collapsed && <div className="mx-3 mb-2 h-px bg-border first:hidden" />}
              {groupItems.map((item) => {
                const label = navLabel(item, role);
                const link = (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        "relative flex h-8.5 items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 text-[13.5px] font-medium transition-colors duration-150",
                        collapsed && "justify-center px-0",
                        isActive
                          ? "bg-sidebar-active text-sidebar-active-foreground [&_svg]:text-primary"
                          : "hover:bg-accent hover:text-foreground",
                      )
                    }
                  >
                    <item.icon className="size-[18px] shrink-0" strokeWidth={1.8} />
                    {!collapsed && <span className="truncate">{label}</span>}
                  </NavLink>
                );
                return collapsed ? (
                  <Tooltip key={item.to} content={label} side="right">
                    {link}
                  </Tooltip>
                ) : (
                  link
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className={cn("shrink-0 border-t p-3", collapsed && "flex flex-col items-center px-2")}>
        {!collapsed && <TenantBadge />}
        {!mobile && (
          <button
            type="button"
            onClick={toggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "mt-2 flex h-8 items-center gap-2 rounded-[var(--radius-control)] px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
              collapsed ? "justify-center px-2" : "w-full",
            )}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            {!collapsed && "Collapse"}
            {!collapsed && <kbd className="ml-auto grid h-5 min-w-5 place-items-center rounded border bg-muted px-1 font-sans text-[11px] text-muted-foreground">[</kbd>}
          </button>
        )}
      </div>
    </aside>
  );
}

function TenantBadge() {
  const role = useRole();
  const tenant = useOwnManpower();
  return (
    <div className="rounded-[var(--radius-control)] bg-muted/60 px-3 py-2.5">
      <p className="text-[11px] text-muted-foreground">{role === "super_admin" ? "Bluekup platform" : "Agency"}</p>
      {role === "super_admin" ? (
        <p className="truncate text-sm font-medium text-foreground">{ROLE_LABELS.super_admin}</p>
      ) : tenant.isLoading ? (
        <Skeleton className="mt-1 h-4 w-32" />
      ) : (
        <p className="truncate text-sm font-medium text-foreground">{tenant.data?.name || "Your agency"}</p>
      )}
    </div>
  );
}
