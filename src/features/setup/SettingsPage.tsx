import { useOwnManpower } from "@/api/queries";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/PageHeader";
import { ErrorState } from "@/components/shared/States";
import { CvTemplates } from "@/features/platform/CvTemplates";
import { SubscriptionCard } from "@/features/platform/SubscriptionCard";
import { TenantForm } from "@/features/platform/TenantForm";
import { useUrlState } from "@/hooks/useUrlState";

const TABS = [
  { id: "profile", label: "Agency profile" },
  { id: "cv", label: "CV templates" },
  { id: "subscription", label: "Subscription" },
] as const;

/** Settings (spec 6.13, Admin): tenant profile (edit), CV templates (view and preview), subscription. */
export default function SettingsPage() {
  const url = useUrlState();
  const tab = TABS.find((t) => t.id === url.get("tab"))?.id ?? "profile";
  const tenant = useOwnManpower();

  return (
    <div className="space-y-5">
      <PageHeader title="Settings" description="Agency profile, CV templates and subscription." />
      <Tabs value={tab} onValueChange={(v) => url.set({ tab: v === "profile" ? null : v })}>
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <TabsList className="min-w-max">
            {TABS.map((t) => (
              <TabsTrigger key={t.id} value={t.id}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {tenant.isLoading ? (
          <Skeleton className="mt-5 h-80 max-w-3xl" />
        ) : tenant.error || !tenant.data ? (
          <ErrorState className="mt-5" error={tenant.error} onRetry={() => tenant.refetch()} />
        ) : (
          <>
            <TabsContent value="profile" className="mt-5">
              <Card className="max-w-3xl p-5 sm:p-6">
                <h2 className="mb-1 text-[15px] font-semibold">Agency profile</h2>
                <p className="mb-5 text-sm text-muted-foreground">Shown on CVs and emails sent to companies.</p>
                <TenantForm tenant={tenant.data} />
              </Card>
            </TabsContent>
            <TabsContent value="cv" className="mt-5 max-w-3xl">
              <CvTemplates manpowerId={tenant.data.manpower_id} tenantName={tenant.data.name} />
            </TabsContent>
            <TabsContent value="subscription" className="mt-5">
              <SubscriptionCard tenant={tenant.data} className="max-w-md" />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}
