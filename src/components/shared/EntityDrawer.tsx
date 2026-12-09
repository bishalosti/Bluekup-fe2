import type { ReactNode } from "react";
import { Link } from "react-router";
import { ArrowUpRight } from "lucide-react";
import { Sheet, SheetCloseButton, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "./States";

/**
 * Quick view drawer for applicant, demand and event (spec 2.1 "Stay in context").
 * Handles loading (skeleton), error and not-found states itself.
 */
export function EntityDrawer({
  open,
  onOpenChange,
  title,
  subtitle,
  header,
  fullPageHref,
  fullPageLabel = "Open full page",
  isLoading,
  error,
  onRetry,
  actions,
  children,
  size = "md",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Optional custom header block under the title (photo, pills). */
  header?: ReactNode;
  fullPageHref?: string;
  fullPageLabel?: string;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  /** Quick actions shown in the sticky footer. */
  actions?: ReactNode;
  children?: ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent size={size} aria-describedby={undefined}>
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0 space-y-1">
            {isLoading ? (
              <>
                <SheetTitle className="sr-only">Loading</SheetTitle>
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-4 w-32" />
              </>
            ) : (
              <>
                <SheetTitle className="truncate text-base font-semibold">{title}</SheetTitle>
                {subtitle && <SheetDescription className="text-sm text-muted-foreground">{subtitle}</SheetDescription>}
              </>
            )}
          </div>
          <div className="flex items-center gap-1">
            {fullPageHref && !isLoading && !error && (
              <Button variant="ghost" size="sm" asChild>
                <Link to={fullPageHref}>
                  {fullPageLabel} <ArrowUpRight />
                </Link>
              </Button>
            )}
            <SheetCloseButton />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {error ? (
            <ErrorState error={error} onRetry={onRetry} />
          ) : isLoading ? (
            <DrawerSkeleton />
          ) : (
            <>
              {header && <div className="border-b px-5 py-4">{header}</div>}
              <div className="px-5 py-4">{children}</div>
            </>
          )}
        </div>
        {actions && !isLoading && !error && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t bg-card px-5 py-3">{actions}</div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function DrawerSkeleton() {
  return (
    <div className="space-y-6 px-5 py-5">
      <div className="flex items-center gap-3">
        <Skeleton className="size-14 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="grid grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((__, j) => (
            <div key={j} className="space-y-1.5">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-4 w-28" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Label/value grid used inside drawers and read views. */
export function FieldList({ items, columns = 2 }: { items: { label: string; value: ReactNode }[]; columns?: 1 | 2 | 3 }) {
  const cols = { 1: "grid-cols-1", 2: "grid-cols-1 sm:grid-cols-2", 3: "grid-cols-1 sm:grid-cols-3" }[columns];
  return (
    <dl className={`grid gap-x-6 gap-y-4 ${cols}`}>
      {items.map((it) => (
        <div key={it.label} className="min-w-0 space-y-1">
          <dt className="text-xs text-muted-foreground">{it.label}</dt>
          <dd className="truncate text-sm">{it.value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
