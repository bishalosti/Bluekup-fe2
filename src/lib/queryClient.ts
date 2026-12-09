import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { isApiError, shouldRetry } from "@/api/client";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: {
      /** The caller shows the error itself (e.g. inline form errors). */
      silentError?: boolean;
    };
  }
}

/** Errors handled by app-level screens rather than toasts. */
const handledGlobally = (e: unknown) =>
  isApiError(e) && (e.kind === "unauthorized" || e.kind === "subscription" || e.kind === "preview");

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      // Query errors render inline ErrorState components; only log unexpected ones.
      if (!isApiError(error)) console.error(error);
    },
  }),
  mutationCache: new MutationCache({
    onError: (error, variables, _ctx, mutation) => {
      if (mutation.meta?.silentError || handledGlobally(error)) return;
      const message = isApiError(error) ? error.message : "Something went wrong. Try again.";
      // Mutations are not retried automatically; offer a retry button (spec 8).
      toast.error(message, {
        action: {
          label: "Retry",
          onClick: () => {
            void mutation.execute(variables);
          },
        },
      });
    },
  }),
  defaultOptions: {
    queries: {
      retry: shouldRetry,
      retryDelay: (attempt) => Math.min(800 * 2 ** attempt, 4000),
      staleTime: 30_000,
      // Window-focus refetch is opted into per query (lists and dashboard only, spec 4.1).
      refetchOnWindowFocus: false,
    },
    mutations: { retry: false },
  },
});
