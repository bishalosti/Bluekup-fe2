import { useParams } from "react-router";
import { Globe, Mail, MapPin, Pencil, Phone } from "lucide-react";
import { useTenant } from "@/api/queries";
import type { Manpower } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/PageHeader";
import { Pill } from "@/components/shared/Pills";
import { ErrorState, NotFoundState } from "@/components/shared/States";
import { formatPhone } from "@/components/shared/PhoneInput";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { isApiError } from "@/api/client";
import { useUrlState } from "@/hooks/useUrlState";
import { countryName } from "@/lib/countries";
import { CvTemplates } from "./CvTemplates";
import { SubscriptionCard } from "./SubscriptionCard";
import { SUB_LABEL, SUB_TONE, subscriptionOf } from "./tenant";
import { TenantForm } from "./TenantForm";

/**
 * Tenant page (spec 6.14): profile and subscription cards, CV templates tab.
 * Users, agencies and billing tabs need platform endpoints (B10), so they are not shown.
 */
export default function TenantPage() {
  const { tenantId } = useParams();
  const url = useUrlState();
  const editing = url.getBool("edit");
  const tab = url.get("tab") === "cv" ? "cv" : "overview";
  const q = useTenant(tenantId);

  if (q.isLoading)
    return (
      <div className="space-y-5" aria-busy="true">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-5 lg:grid-cols-3">
          <Skeleton className="h-56 lg:col-span-2" />
          <Skeleton className="h-56" />
        </div>
      </div>
    );
  if (q.error) return isApiError(q.error) && q.error.status === 404 ? <NotFoundState /> : <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const t = q.data;
  if (!t) return <NotFoundState />;
  const sub = subscriptionOf(t);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.name || "Tenant"}
        meta={
          <Pill tone={SUB_TONE[sub.status]} dot>
            {SUB_LABEL[sub.status]}
          </Pill>
        }
        description={t.subscription_type ? `${t.subscription_type} plan` : undefined}
      />
      <Tabs value={tab} onValueChange={(v) => url.set({ tab: v === "overview" ? null : v, edit: null })}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="cv">CV templates</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-5">
          <div className="grid items-start gap-5 lg:grid-cols-3">
            <Card className="p-5 sm:p-6 lg:col-span-2">
              <div className="mb-5 flex items-center justify-between gap-3">
                <h2 className="text-[15px] font-semibold">{editing ? "Edit profile" : "Profile"}</h2>
                {!editing && (
                  <Button size="sm" onClick={() => url.set({ edit: true })}>
                    <Pencil /> Edit
                  </Button>
                )}
              </div>
              {editing ? <TenantForm tenant={t} showPlan onSaved={() => url.set({ edit: null })} onCancel={() => url.set({ edit: null })} /> : <TenantProfile tenant={t} />}
            </Card>
            <SubscriptionCard tenant={t} />
          </div>
        </TabsContent>
        <TabsContent value="cv" className="mt-5">
          <CvTemplates manpowerId={t.manpower_id} tenantName={t.name} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export function TenantProfile({ tenant: t }: { tenant: Manpower }) {
  const items = [
    { icon: Mail, label: "Admin email", value: t.email ? <a className="hover:underline" href={`mailto:${t.email}`}>{t.email}</a> : null },
    { icon: Phone, label: "Phone", value: t.phone ? <span className="tabular">{formatPhone(t.phone)}</span> : null },
    { icon: Globe, label: "Website", value: t.website ? <a className="hover:underline" href={t.website} target="_blank" rel="noreferrer noopener">{t.website.replace(/^https?:\/\//, "")}</a> : null },
    { icon: MapPin, label: "Address", value: [t.address, countryName(t.country)].filter(Boolean).join(", ") || null },
  ];
  return (
    <div className="space-y-5">
      <dl className="grid gap-4 sm:grid-cols-2">
        {items.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex gap-3">
            <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-0.5 break-words text-sm">{value ?? <span className="text-muted-foreground">Not set</span>}</dd>
            </div>
          </div>
        ))}
      </dl>
      {t.description && <p className="border-t pt-4 text-sm whitespace-pre-line text-muted-foreground">{t.description}</p>}
    </div>
  );
}
