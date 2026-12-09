import { useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, FileText, Printer } from "lucide-react";
import * as ep from "@/api/endpoints";
import { useCvTemplates } from "@/api/queries";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/shared/States";
import { downloadFile } from "./model";

interface Picked {
  cvId: string;
  cvName: string;
}

/** CV templates come from the cached reference list (spec 4.2). */
function TemplateItems({ onPick }: { onPick: (p: Picked) => void }) {
  const q = useCvTemplates();
  if (q.isLoading) return <div className="space-y-1 p-2"><Skeleton className="h-4 w-32" /><Skeleton className="h-4 w-24" /></div>;
  if (q.error) return <p className="px-2 py-1.5 text-xs text-destructive">Could not load templates</p>;
  if (!q.data?.length) return <p className="px-2 py-1.5 text-xs text-muted-foreground">No CV templates yet. The Bluekup team can add them.</p>;
  return (
    <>
      {q.data.map((t) => (
        <DropdownMenuItem key={t.cv_id} onSelect={() => onPick({ cvId: t.cv_id, cvName: t.cv_name })}>
          <FileText /> {t.cv_name}
        </DropdownMenuItem>
      ))}
    </>
  );
}

/** "Build CV" as its own menu button (profile header). */
export function CvMenuButton({ applicantId, applicantName }: { applicantId: string; applicantName: string }) {
  const can = useCan();
  const [picked, setPicked] = useState<Picked | null>(null);
  if (!can("applicant.cv.build")) return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button>
            <FileText /> Build CV
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56">
          <DropdownMenuLabel>Choose a template</DropdownMenuLabel>
          <TemplateItems onPick={setPicked} />
        </DropdownMenuContent>
      </DropdownMenu>
      <CvPreview applicantId={applicantId} applicantName={applicantName} picked={picked} onClose={() => setPicked(null)} />
    </>
  );
}

/** "Build CV" as a submenu inside another menu (row actions). */
export function CvSubMenu({ onPick, children = "Build CV" }: { onPick: (p: Picked) => void; children?: ReactNode }) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <FileText /> {children}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-56">
        <TemplateItems onPick={onPick} />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

/**
 * Renders GET /applicants/{id}/cv?cv_id= in a sandboxed iframe (scripts never run),
 * with Print and Download.
 */
export function CvPreview({
  applicantId,
  applicantName,
  picked,
  onClose,
}: {
  applicantId: string;
  applicantName: string;
  picked: Picked | null;
  onClose: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const q = useQuery({
    queryKey: ["applicant", applicantId, "cv", picked?.cvId],
    queryFn: () => ep.applicants.cv(applicantId, picked!.cvId),
    enabled: Boolean(picked),
    staleTime: 30_000,
  });
  const fileName = `${(applicantName || "applicant").replace(/[^\w-]+/g, "_")}_${(picked?.cvName ?? "cv").replace(/[^\w-]+/g, "_")}.html`;

  return (
    <Dialog open={Boolean(picked)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[90dvh] max-w-4xl flex-col gap-0 p-0" hideClose>
        <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
          <div className="min-w-0">
            <DialogTitle className="truncate text-base font-semibold">CV · {applicantName}</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">{picked?.cvName}</DialogDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" disabled={!q.data} onClick={() => frame.current?.contentWindow?.print()}>
              <Printer /> Print or save PDF
            </Button>
            <Button size="sm" disabled={!q.data} onClick={() => q.data && downloadFile(q.data, fileName, "text/html;charset=utf-8")}>
              <Download /> Download
            </Button>
            <Button size="sm" variant="ghost" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 bg-muted p-4">
          {q.isLoading ? (
            <Skeleton className="mx-auto h-full max-w-[800px] rounded-md bg-card" />
          ) : q.error ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : (
            // allow-same-origin without allow-scripts: the CV's own scripts never run, but the parent can print it.
            <iframe ref={frame} title="CV preview" sandbox="allow-same-origin allow-modals" srcDoc={q.data} className="mx-auto h-full w-full max-w-[860px] rounded-md bg-white shadow-soft" />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
