import { useNavigate } from "react-router";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/PageHeader";
import { TenantForm } from "./TenantForm";

/** New tenant (spec 6.14): name, admin email, phone required; country, address, website, plan optional. */
export default function NewTenantPage() {
  const navigate = useNavigate();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title="New tenant" description="Creates the agency account and its first admin user." />
      <Card className="p-5 sm:p-6">
        <TenantForm showPlan onSaved={(id) => navigate(`/tenants/${id}`, { replace: true })} onCancel={() => navigate("/tenants")} />
      </Card>
      <p className="text-sm text-muted-foreground">The subscription starts with no end date. Extend it from the tenant page once billing is agreed.</p>
    </div>
  );
}
