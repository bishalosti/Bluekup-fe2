import { useEffect, useReducer } from "react";
import { Link, useMatches, type UIMatch } from "react-router";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Role } from "@/api/types";
import { useRole } from "@/auth/session";

export interface CrumbContext {
  params: Record<string, string | undefined>;
  qc: QueryClient;
  role: Role;
}

export interface RouteHandle {
  /** Human label. Never a raw UUID (spec 10 #3): detail routes read the name from the cache. */
  crumb?: string | ((ctx: CrumbContext) => string);
}

/** Breadcrumb from route handles (spec 2.3). */
export function Breadcrumbs() {
  const matches = useMatches() as UIMatch<unknown, RouteHandle | undefined>[];
  const qc = useQueryClient();
  const role = useRole();
  // Re-render when a detail query lands, so a crumb that read an empty cache picks up the name.
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(
    () =>
      qc.getQueryCache().subscribe((e) => {
        if (e.type === "updated" && e.action.type === "success") bump();
      }),
    [qc],
  );
  if (!role) return null;

  const crumbs = matches
    .filter((m) => m.handle?.crumb)
    .map((m) => {
      const c = m.handle!.crumb!;
      return { to: m.pathname, label: typeof c === "function" ? c({ params: m.params, qc, role }) : c };
    });

  if (crumbs.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            // Chevron lives inside the <li> (valid list markup). On phones only the current page shows, without a chevron.
            <li key={c.to} className={last ? "flex min-w-0 items-center gap-1.5 font-medium" : "hidden shrink-0 items-center gap-1.5 sm:flex"}>
              {i > 0 && <ChevronRight className={cn("size-3.5 shrink-0 text-muted-foreground", last && "max-sm:hidden")} aria-hidden />}
              {last ? (
                <span aria-current="page" className="truncate">
                  {c.label}
                </span>
              ) : (
                <Link to={c.to} className="text-muted-foreground transition-colors hover:text-foreground">
                  {c.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
