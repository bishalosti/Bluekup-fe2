import * as React from "react";
import { Popover as P } from "radix-ui";
import { cn } from "@/lib/utils";
import { popoverSurface } from "./dropdown-menu";

export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export const PopoverAnchor = P.Anchor;
export const PopoverClose = P.Close;

export function PopoverContent({ className, align = "start", sideOffset = 6, ...props }: React.ComponentProps<typeof P.Content>) {
  return (
    <P.Portal>
      <P.Content align={align} sideOffset={sideOffset} className={cn(popoverSurface, "p-0", className)} {...props} />
    </P.Portal>
  );
}
