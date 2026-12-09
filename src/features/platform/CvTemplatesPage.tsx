import { useMemo } from "react";
import { FileCode2 } from "lucide-react";
import { useTenants } from "@/api/queries";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/shared/Field";
import { PageHeader } from "@/components/shared/PageHeader";
import { Combobox } from "@/components/shared/Combobox";
import { EmptyState } from "@/components/shared/States";
import { useUrlState } from "@/hooks/useUrlState";
import { CvTemplates } from "./CvTemplates";

/** CV templates (spec 6.14, Super Admin): pick a tenant, then list, create and delete its templates. */
export default function CvTemplatesPage() {
  const url = useUrlState();
  const tenantId = url.get("tenant");
  const tenants = useTenants();
  const options = useMemo(
    () => (tenants.data ?? []).map((t) => ({ value: t.manpower_id, label: t.name || t.email || "Tenant", keywords: [t.email ?? ""] })).sort((a, b) => a.label.localeCompare(b.label)),
    [tenants.data],
  );
  const tenant = tenants.data?.find((t) => t.manpower_id === tenantId);

  return (
    <div className="space-y-5">
      <PageHeader title="CV templates" description="Templates each agency uses to build applicant CVs." />
      <Card className="p-4">
        <Field label="Tenant" className="max-w-md">
          <Combobox
            options={options}
            value={tenantId ?? null}
            onChange={(v) => url.set({ tenant: v })}
            loading={tenants.isLoading}
            error={Boolean(tenants.error)}
            placeholder="Choose a tenant"
            searchPlaceholder="Search tenants"
          />
        </Field>
      </Card>
      {tenant ? (
        <CvTemplates manpowerId={tenant.manpower_id} tenantName={tenant.name} />
      ) : (
        <Card>
          <EmptyState icon={<FileCode2 />} title="Choose a tenant" description="Templates belong to one agency. Pick one to see and manage its templates." />
        </Card>
      )}
    </div>
  );
}
