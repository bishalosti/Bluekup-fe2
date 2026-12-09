import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { AlertTriangle, ArrowLeft, Inbox, Lock, PlugZap, RotateCw, SearchX, WifiOff } from "lucide-react";
import { isApiError } from "@/api/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function StateFrame({
  icon,
  title,
  description,
  children,
  tone = "neutral",
  className,
  compact,
}: {
  icon: ReactNode;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  tone?: "neutral" | "danger" | "brand";
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "gap-2 px-4 py-8" : "gap-3 px-6 py-16",
        className,
      )}
    >
      <div
        className={cn(
          "grid place-items-center rounded-full [&_svg]:size-5",
          compact ? "size-10" : "size-12",
          tone === "danger" && "bg-status-red-bg text-status-red-fg",
          tone === "brand" && "bg-primary-soft text-primary-soft-foreground",
          tone === "neutral" && "bg-muted text-muted-foreground",
        )}
      >
        {icon}
      </div>
      <div className="max-w-sm space-y-1">
        <p className="text-[15px] font-semibold">{title}</p>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="mt-2 flex flex-wrap items-center justify-center gap-2">{children}</div>}
    </div>
  );
}

/** Friendly empty state with optional actions (spec 6.3 empty state). */
export function EmptyState({
  title = "Nothing here yet",
  description,
  icon = <Inbox />,
  children,
  className,
  compact,
}: {
  title?: string;
  description?: ReactNode;
  icon?: ReactNode;
  children?: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <StateFrame icon={icon} title={title} description={description} className={className} compact={compact}>
      {children}
    </StateFrame>
  );
}

/** No results for the current filters. */
export function NoResults({ onClear, compact }: { onClear?: () => void; compact?: boolean }) {
  return (
    <StateFrame icon={<SearchX />} title="No matches" description="Try a different search or clear the filters." compact={compact}>
      {onClear && (
        <Button size="sm" onClick={onClear}>
          Clear filters
        </Button>
      )}
    </StateFrame>
  );
}

/** Error state for a failed query, with Retry. Understands ApiError kinds (spec 8). */
export function ErrorState({
  error,
  onRetry,
  title,
  className,
  compact,
}: {
  error?: unknown;
  onRetry?: () => void;
  title?: string;
  className?: string;
  compact?: boolean;
}) {
  if (isApiError(error)) {
    if (error.kind === "notFound") return <NotFoundState compact={compact} className={className} />;
    if (error.kind === "forbidden") return <NoAccess compact={compact} className={className} />;
    if (error.kind === "preview") {
      return (
        <StateFrame
          icon={<PlugZap />}
          tone="brand"
          title="Preview mode"
          description="No backend is connected, so there is no data to show."
          compact={compact}
          className={className}
        />
      );
    }
  }
  const network = isApiError(error) && error.kind === "network";
  const message = isApiError(error) ? error.message : "Something went wrong while loading this.";
  return (
    <StateFrame
      icon={network ? <WifiOff /> : <AlertTriangle />}
      tone="danger"
      title={title ?? (network ? "You appear to be offline" : "Could not load this")}
      description={message}
      compact={compact}
      className={className}
    >
      {onRetry && (
        <Button size="sm" onClick={onRetry}>
          <RotateCw /> Try again
        </Button>
      )}
    </StateFrame>
  );
}

/** Shown on routes and sections the role cannot use (spec 5.3). */
export function NoAccess({
  className,
  compact,
  description = "This area is not available for your role. If you think this is a mistake, contact your administrator.",
}: {
  className?: string;
  compact?: boolean;
  description?: string;
}) {
  return (
    <StateFrame
      icon={<Lock />}
      title="You do not have access"
      description={description}
      compact={compact}
      className={className}
    >
      <Button size="sm" asChild>
        <Link to="/">Go to Home</Link>
      </Button>
    </StateFrame>
  );
}

/** 404 and out-of-scope deep links (spec 5.3, 8). */
export function NotFoundState({ className, compact }: { className?: string; compact?: boolean }) {
  const navigate = useNavigate();
  return (
    <StateFrame
      icon={<SearchX />}
      title="Not found or you do not have access"
      description="The item may have been removed, or it belongs to another agency or company."
      compact={compact}
      className={className}
    >
      <Button size="sm" onClick={() => navigate(-1)}>
        <ArrowLeft /> Go back
      </Button>
    </StateFrame>
  );
}
