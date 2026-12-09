import { cn } from "@/lib/utils";

/**
 * Bluekup logo.
 *  - collapsed: the round mark only
 *  - light theme: the full wordmark image (blue text)
 *  - dark theme: the round mark with white text, since the blue wordmark is hard to read on dark backgrounds
 */
export function BrandMark({ className, collapsed }: { className?: string; collapsed?: boolean }) {
  if (collapsed) {
    return (
      <div className={cn("flex w-fit items-center", className)}>
        <img src="/logo.png" alt="Bluekup" className="size-8 shrink-0" draggable={false} />
      </div>
    );
  }
  return (
    <div className={cn("flex w-fit items-center", className)}>
      <img src="/logo-wordmark.png" alt="Bluekup" className="h-8 w-auto dark:hidden" draggable={false} />
      <span className="hidden items-center gap-2.5 dark:flex">
        <img src="/logo.png" alt="" className="size-8 shrink-0" draggable={false} />
        <span className="text-[17px] font-semibold tracking-[-0.02em]">Bluekup</span>
      </span>
    </div>
  );
}
