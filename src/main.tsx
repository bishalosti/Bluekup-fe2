import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { QueryClientProvider } from "@tanstack/react-query";
import "./index.css";
import { queryClient } from "@/lib/queryClient";
import { restoreSession, useSession } from "@/auth/session";
import { router } from "@/routes/router";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import "@/stores/prefs";

// A different user must never see the previous user's cached data.
useSession.subscribe((state, prev) => {
  if (prev.status === "signedIn" && state.status === "signedOut") queryClient.clear();
});

void restoreSession();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        <RouterProvider router={router} />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  </StrictMode>,
);
