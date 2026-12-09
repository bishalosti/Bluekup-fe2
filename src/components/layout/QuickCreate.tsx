import { useNavigate } from "react-router";
import { Briefcase, Building2, Landmark, Network, Plus, UserPlus, UserRoundPlus } from "lucide-react";
import type { Action } from "@/auth/permissions";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip } from "@/components/ui/tooltip";

const ITEMS: { label: string; to: string; action: Action; icon: typeof Plus }[] = [
  { label: "New applicant", to: "/applicants/new", action: "applicant.create", icon: UserRoundPlus },
  { label: "New demand", to: "/demands/new", action: "demand.create", icon: Briefcase },
  { label: "New company", to: "/companies?new=1", action: "company.manage", icon: Building2 },
  { label: "New agency", to: "/agencies?new=1", action: "agency.manage", icon: Network },
  { label: "Invite user", to: "/users?new=1", action: "user.manage", icon: UserPlus },
  { label: "New tenant", to: "/tenants/new", action: "tenant.create", icon: Landmark },
];

/** Quick create (+) menu. Only shows what the role may create; hidden when nothing is allowed. */
export function QuickCreate() {
  const can = useCan();
  const navigate = useNavigate();
  const items = ITEMS.filter((i) => can(i.action));
  if (!items.length) return null;

  return (
    <DropdownMenu>
      <Tooltip content="Create">
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Create">
            <Plus />
          </Button>
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent className="w-52">
        <DropdownMenuLabel>Create</DropdownMenuLabel>
        {items.map((i) => (
          <DropdownMenuItem key={i.to} onSelect={() => navigate(i.to)}>
            <i.icon /> {i.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
