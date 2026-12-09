import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Footer for cursor lists (spec 4.3): "Showing N" (never "of N" or "Page X of Y"),
 * Load more button, auto-load when scrolled near the end, and rows-per-page (maps to `limit`).
 */
export function InfiniteListFooter({
  count,
  noun = "results",
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  pageSize,
  onPageSizeChange,
  autoLoad = true,
  className,
}: {
  count: number;
  noun?: string;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  fetchNextPage: () => unknown;
  pageSize?: number;
  onPageSizeChange?: (n: 25 | 50 | 100) => void;
  autoLoad?: boolean;
  className?: string;
}) {
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!autoLoad || !hasNextPage || isFetchingNextPage || !sentinel.current) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) fetchNextPage();
      },
      { rootMargin: "240px" },
    );
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [autoLoad, hasNextPage, isFetchingNextPage, fetchNextPage]);

  return (
    <div ref={sentinel} className={cn("flex flex-wrap items-center justify-between gap-3 border-t px-4 py-2.5 text-[13px]", className)}>
      <span className="text-muted-foreground tabular" aria-live="polite">
        Showing {formatNumber(count)} {noun}
        {!hasNextPage && count > 0 ? " (all loaded)" : ""}
      </span>

      <div className="flex items-center gap-3">
        {hasNextPage && (
          <Button size="sm" onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
            {isFetchingNextPage ? (
              <>
                <Loader2 className="animate-spin" /> Loading
              </>
            ) : (
              "Load more"
            )}
          </Button>
        )}
        {onPageSizeChange && (
          <label className="flex items-center gap-2 text-muted-foreground">
            Rows
            <select
              className="h-8 rounded-md border border-input bg-card px-2 text-[13px] text-foreground"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value) as 25 | 50 | 100)}
            >
              {[25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </div>
  );
}
