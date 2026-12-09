import type { ReactNode } from "react";
import { BrandMark } from "@/components/layout/Brand";

/** Split layout: brand panel left, form right (spec 6.1). */
export function AuthLayout({ title, description, children, footer }: { title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <aside className="relative hidden overflow-hidden bg-[#0d1b4d] text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          aria-hidden
          className="absolute inset-0 opacity-90"
          style={{
            background:
              "radial-gradient(1200px 600px at -10% -10%, rgba(47,91,255,0.55), transparent 60%), radial-gradient(800px 500px at 120% 110%, rgba(139,92,246,0.35), transparent 60%)",
          }}
        />
        <div aria-hidden className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "22px 22px" }} />
        <div className="relative flex items-center gap-2.5">
          <img src="/logo.png" alt="" className="size-9 rounded-full ring-2 ring-white/90" draggable={false} />
          <span className="text-lg font-semibold tracking-[-0.02em]">Bluekup</span>
        </div>
        <div className="relative max-w-md space-y-5">
          <h2 className="text-[34px] leading-[1.15] font-semibold tracking-[-0.03em]">Every worker, every demand, one calm place.</h2>
          <p className="text-[15px] leading-relaxed text-white/75">
            Register applicants from a passport photo, follow each one from offer letter to flight, and let employers choose candidates in a click.
          </p>
          <ul className="space-y-2.5 text-sm text-white/85">
            {["Passport scan with automatic fill", "Pipeline from intake to deployed", "Client portal for employers"].map((t) => (
              <li key={t} className="flex items-center gap-2.5">
                <span className="grid size-5 place-items-center rounded-full bg-white/15">
                  <svg viewBox="0 0 12 12" className="size-3" aria-hidden>
                    <path d="M2.5 6.2 5 8.5l4.5-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/50">© {new Date().getFullYear()} Bluekup</p>
      </aside>

      <main className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-[380px] space-y-8 animate-in fade-in-0 slide-in-from-bottom-1 duration-300">
          <BrandMark className="lg:hidden" />
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-[-0.02em]">{title}</h1>
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
          </div>
          {children}
          {footer && <div className="text-center text-sm text-muted-foreground">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
