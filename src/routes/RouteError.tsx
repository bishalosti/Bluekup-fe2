import { useRouteError } from "react-router";
import { ErrorState } from "@/components/shared/States";

/** Inline error for a crashed page: the shell and navigation stay usable (spec 8). */
export function RouteError() {
  const error = useRouteError();
  if (import.meta.env.DEV) console.error(error);
  return <ErrorState error={error} title="This page hit a problem" onRetry={() => window.location.reload()} />;
}
