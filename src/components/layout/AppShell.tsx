import { Suspense, useCallback, useState } from "react";
import { Outlet, useLocation } from "react-router";
import { Menu, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useHotkey, isMac } from "@/hooks/useHotkey";
import { usePrefs } from "@/stores/prefs";
import { Breadcrumbs } from "./Breadcrumbs";
import { CommandPalette } from "./CommandPalette";
import { QuickCreate } from "./QuickCreate";
import { Sidebar } from "./Sidebar";
import { ThemeMenu } from "./ThemeMenu";
import { TodayBell } from "./TodayBell";
import { UserMenu } from "./UserMenu";

/** App shell (spec 2.3): sidebar, top bar, content. Drawers render in portals above it. */
export function AppShell() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const toggleSidebar = usePrefs((s) => s.toggleSidebar);
  const location = useLocation();

  useHotkey("k", useCallback(() => setPaletteOpen((o) => !o), []), { mod: true });
  useHotkey("/", useCallback(() => setPaletteOpen(true), []));
  useHotkey("[", toggleSidebar);

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:shadow-soft"
      >
        Skip to content
      </a>

      <div className="hidden lg:flex">
        <Sidebar />
      </div>

      <Sheet open={mobileNav} onOpenChange={setMobileNav}>
        <SheetContent size="sm" className="left-0 right-auto w-[280px] border-r border-l-0 data-[state=open]:slide-in-from-left data-[state=closed]:slide-out-to-left" aria-describedby={undefined}>
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <Sidebar mobile onNavigate={() => setMobileNav(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b bg-background/80 px-3 backdrop-blur-md supports-[backdrop-filter]:bg-background/65 sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation" onClick={() => setMobileNav(true)}>
            <Menu />
          </Button>
          <div className="min-w-0 flex-1">
            <Breadcrumbs />
          </div>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="hidden h-9 w-72 items-center gap-2.5 rounded-[var(--radius-control)] border border-input bg-card pr-1.5 pl-3 text-sm text-muted-foreground shadow-xs transition-[background-color,border-color] duration-150 hover:bg-accent/60 md:flex"
          >
            <Search className="size-4 shrink-0" />
            <span className="flex-1 text-left">Search…</span>
            <Kbd className="px-1.5">{isMac ? "⌘K" : "Ctrl K"}</Kbd>
          </button>
          <Button variant="ghost" size="icon" className="md:hidden" aria-label="Search" onClick={() => setPaletteOpen(true)}>
            <Search />
          </Button>

          <div className="flex items-center gap-1">
            <TodayBell />
            <QuickCreate />
            <ThemeMenu />
            <div className="mx-1.5 h-5 w-px bg-border" aria-hidden />
            <UserMenu />
          </div>
        </header>

        <main id="main" className="min-h-0 flex-1 overflow-y-auto">
          <div key={location.pathname} className="mx-auto w-full max-w-[1440px] px-4 pt-6 pb-10 animate-in fade-in-0 slide-in-from-bottom-1 duration-300 ease-out sm:px-6 lg:px-8">
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      <div className="space-y-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-24" />
      </div>
      <Skeleton className="h-[420px] w-full rounded-[var(--radius-card)]" />
    </div>
  );
}
