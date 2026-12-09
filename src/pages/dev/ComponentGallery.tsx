import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DataTable } from "@/components/shared/DataTable";
import { DateField } from "@/components/shared/DateField";
import { EntityDrawer, FieldList } from "@/components/shared/EntityDrawer";
import { Field } from "@/components/shared/Field";
import { FileDropzone } from "@/components/shared/FileDropzone";
import { FilterBar } from "@/components/shared/FilterBar";
import { FormDrawer } from "@/components/shared/FormDrawer";
import { InfiniteListFooter } from "@/components/shared/InfiniteListFooter";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { PaymentPill, SelectionPill, StagePill, StatusPill, TrcPill } from "@/components/shared/Pills";
import { PhoneInput } from "@/components/shared/PhoneInput";
import { CountrySelect, CurrencySelect, NationalitySelect } from "@/components/shared/Selects";
import { EmptyState, ErrorState, NoAccess } from "@/components/shared/States";
import { undoToast } from "@/components/shared/UndoToast";
import { APPLICANT_DEMAND_STATUSES, PAYMENT_STATUSES, SELECTION_STATUSES, TRC_STATUSES } from "@/api/types";
import { ApiError } from "@/api/client";
import { useUrlState } from "@/hooks/useUrlState";
import { formatDate } from "@/lib/format";
import { STAGES } from "@/lib/status";

/** Dev-only gallery of the Phase 0 shared components, with sample data. Not routed in production. */

interface Row {
  id: string;
  name: string;
  passport: string;
  status: string;
  selection: string;
  created: string;
}

const NAMES = ["Ram Bahadur Thapa", "Sita Kumari Rai", "Bikash Gurung", "Anil Shrestha", "Pooja Tamang", "Suresh Yadav", "Gita Magar", "Prakash Karki"];
const ALL_ROWS: Row[] = Array.from({ length: 260 }, (_, i) => ({
  id: `r${i}`,
  name: NAMES[i % NAMES.length],
  passport: `PA${(1000000 + i * 7919).toString().slice(0, 7)}`,
  status: APPLICANT_DEMAND_STATUSES[i % APPLICANT_DEMAND_STATUSES.length],
  selection: SELECTION_STATUSES[i % SELECTION_STATUSES.length],
  created: new Date(2026, 10, 1 + (i % 30)).toISOString().slice(0, 10),
}));

export default function ComponentGallery() {
  const url = useUrlState();
  const [loaded, setLoaded] = useState(25);
  const [drawer, setDrawer] = useState<Row | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [date, setDate] = useState<string | null>("2026-01-12");
  const [country, setCountry] = useState<string | null>("Qatar");
  const [currency, setCurrency] = useState<string | null>("QAR");
  const [nationality, setNationality] = useState<string | null>("NEPALESE");
  const [progress, setProgress] = useState<number | null>(null);

  const q = (url.get("q") ?? "").toLowerCase();
  const stages = url.getAll("stage");
  const filtered = useMemo(
    () =>
      ALL_ROWS.filter((r) => (!q || r.name.toLowerCase().includes(q) || r.passport.toLowerCase().includes(q)) && (!stages.length || stages.some((s) => STAGES.find((x) => x.id === s)?.statuses.includes(r.status as never)))),
    [q, stages],
  );
  const rows = filtered.slice(0, loaded);

  const columns = useMemo<ColumnDef<Row, unknown>[]>(
    () => [
      { accessorKey: "name", header: "Name", cell: (c) => <span className="font-medium">{c.getValue() as string}</span> },
      { accessorKey: "passport", header: "Passport no", cell: (c) => <span className="tabular">{c.getValue() as string}</span> },
      { accessorKey: "status", header: "Status", cell: (c) => <StatusPill status={c.getValue() as string} /> },
      { accessorKey: "selection", header: "Selection", cell: (c) => <SelectionPill selection={c.getValue() as string} /> },
      { accessorKey: "created", header: "Created", cell: (c) => formatDate(c.getValue() as string) },
    ],
    [],
  );

  const fakeUpload = () => {
    setProgress(0);
    let p = 0;
    const t = setInterval(() => {
      p += 20;
      setProgress(p);
      if (p >= 100) clearInterval(t);
    }, 250);
  };

  return (
    <div className="space-y-8">
      <PageHeader title="Component gallery" description="Dev only. Phase 0 shared components with sample data." />

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">FilterBar, DataTable, InfiniteListFooter</h2>
        <FilterBar
          searchPlaceholder="Search name or passport"
          savedViewsId="gallery"
          resetKeys={["sort"]}
          filters={[
            { key: "stage", label: "Stage", multi: true, options: STAGES.map((s) => ({ value: s.id, label: s.label })) },
            { type: "toggle", key: "cancelled", label: "Cancelled" },
          ]}
        />
        <DataTable
          id="gallery"
          columns={columns}
          data={rows}
          getRowId={(r) => r.id}
          selectable
          onRowClick={setDrawer}
          bulkActions={(sel, clear) => (
            <ConfirmDialog
              trigger={
                <Button size="sm" variant="destructive-ghost">
                  <Trash2 /> Delete {sel.length}
                </Button>
              }
              title={`Delete ${sel.length} applicants?`}
              description="This removes their profiles and files. It cannot be undone."
              onConfirm={() => {
                clear();
                toast.success("Deleted (not really, this is a demo)");
              }}
            />
          )}
          footer={
            <InfiniteListFooter
              count={rows.length}
              noun="applicants"
              hasNextPage={loaded < filtered.length}
              fetchNextPage={() => setLoaded((n) => n + 25)}
              pageSize={25}
              onPageSizeChange={() => undefined}
            />
          }
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Pills</h2>
        <Card>
          <CardContent className="flex flex-wrap gap-2 pt-5">
            {STAGES.map((s) => <StagePill key={s.id} stage={s.id} />)}
            {SELECTION_STATUSES.map((s) => <SelectionPill key={s} selection={s} />)}
            {PAYMENT_STATUSES.map((s) => <PaymentPill key={s} status={s} />)}
            {TRC_STATUSES.map((s) => <TrcPill key={s} status={s} />)}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Inputs</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone" hint={phone || "E.164 output appears here"}>
              <PhoneInput value={phone} onChange={setPhone} />
            </Field>
            <Field label="Date" hint={date ?? "Stored as YYYY-MM-DD"}>
              <DateField value={date} onChange={setDate} />
            </Field>
            <Field label="Country">
              <CountrySelect value={country} onChange={setCountry} />
            </Field>
            <Field label="Currency">
              <CurrencySelect value={currency} onChange={setCurrency} />
            </Field>
            <Field label="Nationality" required>
              <NationalitySelect value={nationality} onChange={setNationality} />
            </Field>
            <Field label="Text with error" error="Passport number is required">
              <Input />
            </Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>FileDropzone, toasts, drawers</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <FileDropzone onFiles={fakeUpload} progress={progress} title="Scan passport" hint="Image or PDF, up to 10 MB" />
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => undoToast("Status set to Visa received", () => toast("Undone"))}>Undo toast</Button>
              <Button onClick={() => setFormOpen(true)}>Form drawer</Button>
              <Button variant="primary" onClick={() => setDrawer(ALL_ROWS[0])}>
                Entity drawer
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card>
          <EmptyState title="No applicants yet" description="Scan a passport to add the first one." compact>
            <Button size="sm" variant="primary">
              Scan passport
            </Button>
          </EmptyState>
        </Card>
        <Card>
          <ErrorState error={new ApiError(500, "server", "Something went wrong on our side. Try again.")} onRetry={() => undefined} compact />
        </Card>
        <Card>
          <NoAccess compact />
        </Card>
      </section>

      <EntityDrawer
        open={Boolean(drawer)}
        onOpenChange={(o) => !o && setDrawer(null)}
        title={drawer?.name}
        subtitle={drawer?.passport}
        fullPageHref="/applicants"
        actions={
          <>
            <Button>Add to demand</Button>
            <Button variant="primary">Update status</Button>
          </>
        }
      >
        {drawer && (
          <FieldList
            items={[
              { label: "Status", value: <StatusPill status={drawer.status} /> },
              { label: "Selection", value: <SelectionPill selection={drawer.selection} /> },
              { label: "Created", value: formatDate(drawer.created) },
              { label: "Nationality", value: "Nepali" },
            ]}
          />
        )}
      </EntityDrawer>

      <FormDrawer
        open={formOpen}
        onOpenChange={setFormOpen}
        title="New company"
        dirty
        onSubmit={(e) => {
          e.preventDefault();
          setFormOpen(false);
          toast.success("Saved");
        }}
      >
        <Field label="Name" required>
          <Input />
        </Field>
        <Field label="Country" required>
          <CountrySelect value={null} onChange={() => undefined} />
        </Field>
        <Field label="Phone">
          <PhoneInput value="" onChange={() => undefined} />
        </Field>
      </FormDrawer>
    </div>
  );
}
