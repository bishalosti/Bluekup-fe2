import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertCircle, FlaskConical } from "lucide-react";
import { ROLES, type Role } from "@/api/types";
import * as cognito from "@/auth/cognito";
import { ROLE_LABELS } from "@/auth/permissions";
import { previewSignIn, useSession } from "@/auth/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared/Field";
import { cognitoConfigured, env } from "@/lib/env";
import { safeReturnTo } from "@/routes/guards";
import { AuthLayout } from "./AuthLayout";
import { PasswordInput } from "./PasswordInput";

const schema = z.object({
  email: z.string().trim().min(1, "Enter your email").email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});
type Values = z.infer<typeof schema>;

const SUPPORT_EMAIL = env.supportEmail;

export default function SignIn() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const returnTo = safeReturnTo(params.get("returnTo"));
  const [error, setError] = useState<string | null>(null);

  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: params.get("email") ?? "", password: "" } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ email, password }) => {
    setError(null);
    try {
      const res = await cognito.signIn(email, password);
      if (res.kind === "newPasswordRequired") {
        navigate(`/new-password?returnTo=${encodeURIComponent(returnTo)}`, { replace: true });
        return;
      }
      useSession.getState().setFromToken(res.idToken);
      navigate(returnTo, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    }
  });

  return (
    <AuthLayout
      title="Sign in"
      description="Welcome back. Sign in to continue to Bluekup."
      footer={
        SUPPORT_EMAIL ? (
          <>
            New to Bluekup?{" "}
            <a className="font-medium text-primary hover:underline" href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Bluekup demo request")}`}>
              Request a demo
            </a>
          </>
        ) : null
      }
    >
      {!cognitoConfigured && !env.previewMode && (
        <div role="alert" className="flex gap-2 rounded-[var(--radius-control)] border border-status-amber-dot/30 bg-status-amber-bg px-3 py-2.5 text-sm text-status-amber-fg">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          Sign-in is not configured. Set VITE_COGNITO_USER_POOL_ID and VITE_COGNITO_CLIENT_ID.
        </div>
      )}

      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {error && (
          <div role="alert" className="flex gap-2 rounded-[var(--radius-control)] bg-status-red-bg px-3 py-2.5 text-sm text-status-red-fg animate-in fade-in-0 duration-150">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {error}
          </div>
        )}
        <Field label="Email" error={errors.email?.message}>
          <Input type="email" autoComplete="username" autoFocus inputMode="email" className="h-10" {...form.register("email")} />
        </Field>
        <div className="space-y-1.5">
          <Field label="Password" error={errors.password?.message}>
            <PasswordInput autoComplete="current-password" className="h-10" {...form.register("password")} />
          </Field>
          <div className="flex justify-end">
            <Link
              to={`/forgot-password${form.watch("email") ? `?email=${encodeURIComponent(form.watch("email"))}` : ""}`}
              className="text-[13px] font-medium text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>
        </div>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={isSubmitting} disabled={!cognitoConfigured}>
          Sign in
        </Button>
      </form>

      {env.previewMode && <PreviewRoles onPick={(r) => {
        previewSignIn(r);
        navigate(returnTo, { replace: true });
      }} />}
    </AuthLayout>
  );
}

function PreviewRoles({ onPick }: { onPick: (role: Role) => void }) {
  return (
    <div className="space-y-3 rounded-[var(--radius-card)] border border-dashed p-4">
      <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <FlaskConical className="size-3.5" /> Dev preview: sign in as a role (no Cognito, no API calls)
      </p>
      <div className="grid grid-cols-2 gap-2">
        {ROLES.map((r) => (
          <Button key={r} size="sm" onClick={() => onPick(r)}>
            {ROLE_LABELS[r]}
          </Button>
        ))}
      </div>
    </div>
  );
}
