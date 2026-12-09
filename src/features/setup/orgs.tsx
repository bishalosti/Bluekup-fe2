import type { ReactNode } from "react";
import { Mail, MoreHorizontal, Pencil, Phone, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatPhone } from "@/components/shared/PhoneInput";

/** Small pieces shared by the Companies, Agencies and Users tables. */

export function ContactCell({ email, phone }: { email?: string | null; phone?: string | null }) {
  if (!email && !phone) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="min-w-0 space-y-0.5 text-sm">
      {email && (
        <a href={`mailto:${email}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-1.5 truncate hover:underline">
          <Mail className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate">{email}</span>
        </a>
      )}
      {phone && (
        <span className="tabular flex items-center gap-1.5 whitespace-nowrap text-muted-foreground">
          <Phone className="size-3.5 shrink-0" />
          {formatPhone(phone)}
        </span>
      )}
    </div>
  );
}

/** Row menu with Edit and a destructive item, for Admin only. */
export function RowMenu({ label, onEdit, destructive }: { label: string; onEdit?: () => void; destructive?: { label: string; onSelect: () => void; icon?: ReactNode } }) {
  return (
    <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${label}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {onEdit && (
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil /> Edit
            </DropdownMenuItem>
          )}
          {onEdit && destructive && <DropdownMenuSeparator />}
          {destructive && (
            <DropdownMenuItem destructive onSelect={destructive.onSelect}>
              {destructive.icon ?? <Trash2 />} {destructive.label}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/** Case-insensitive match on any of the given texts (client-side search on small catalogues). */
export const matchesSearch = (q: string | undefined, ...texts: (string | null | undefined)[]) =>
  !q || texts.some((t) => t?.toLowerCase().includes(q.toLowerCase()));

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
