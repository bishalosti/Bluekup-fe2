import { useState, type ComponentProps } from "react";
import { Check, Eye, EyeOff, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function PasswordInput(props: ComponentProps<"input">) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? "text" : "password"} className={cn("pr-10", props.className)} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
        className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

/** Cognito default password policy. */
export const PASSWORD_RULES = [
  { label: "At least 8 characters", test: (p: string) => p.length >= 8 },
  { label: "An uppercase letter", test: (p: string) => /[A-Z]/.test(p) },
  { label: "A lowercase letter", test: (p: string) => /[a-z]/.test(p) },
  { label: "A number", test: (p: string) => /\d/.test(p) },
  { label: "A symbol", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
];

export const passwordMeetsPolicy = (p: string) => PASSWORD_RULES.every((r) => r.test(p));

/** Strength hint shown under a new password (spec 6.1). */
export function PasswordStrength({ value }: { value: string }) {
  const passed = PASSWORD_RULES.filter((r) => r.test(value)).length;
  const tone = passed <= 2 ? "bg-status-red-dot" : passed < 5 ? "bg-status-amber-dot" : "bg-status-green-dot";
  return (
    <div className="space-y-2" aria-live="polite">
      <div className="flex gap-1">
        {PASSWORD_RULES.map((_, i) => (
          <span key={i} className={cn("h-1 flex-1 rounded-full bg-muted transition-colors duration-200", i < passed && tone)} />
        ))}
      </div>
      <ul className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(value);
          return (
            <li key={r.label} className={cn("flex items-center gap-1.5", ok ? "text-status-green-fg" : "text-muted-foreground")}>
              {ok ? <Check className="size-3.5" /> : <X className="size-3.5 opacity-50" />}
              {r.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
