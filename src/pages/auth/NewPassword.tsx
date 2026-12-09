import { useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertCircle } from "lucide-react";
import * as cognito from "@/auth/cognito";
import { useSession } from "@/auth/session";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/shared/Field";
import { safeReturnTo } from "@/routes/guards";
import { AuthLayout } from "./AuthLayout";
import { PasswordInput, PasswordStrength, passwordMeetsPolicy } from "./PasswordInput";

const schema = z
  .object({
    password: z.string().refine(passwordMeetsPolicy, "Password does not meet the requirements"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match" });

/** First login: forced password change for invited users (spec 6.1). */
export default function NewPassword() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const challenge = cognito.getPendingChallenge();
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { password: "", confirm: "" } });

  // The challenge only lives in memory; after a refresh the user signs in again.
  if (!challenge) return <Navigate to="/sign-in" replace />;

  const onSubmit = form.handleSubmit(async ({ password }) => {
    setError(null);
    try {
      const token = await cognito.completeNewPassword(password);
      useSession.getState().setFromToken(token);
      navigate(safeReturnTo(params.get("returnTo")), { replace: true });
    } catch (e) {
      setError((e as Error).message);
    }
  });

  const { errors, isSubmitting } = form.formState;

  return (
    <AuthLayout
      title="Set your password"
      description={
        <>
          Welcome to Bluekup. Choose a password for <span className="font-medium text-foreground">{challenge.email}</span> to finish setting up your account.
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {error && (
          <div role="alert" className="flex gap-2 rounded-[var(--radius-control)] bg-status-red-bg px-3 py-2.5 text-sm text-status-red-fg">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {error}
          </div>
        )}
        <Field label="New password" error={errors.password?.message}>
          <PasswordInput autoComplete="new-password" autoFocus className="h-10" {...form.register("password")} />
        </Field>
        <PasswordStrength value={form.watch("password")} />
        <Field label="Confirm password" error={errors.confirm?.message}>
          <PasswordInput autoComplete="new-password" className="h-10" {...form.register("confirm")} />
        </Field>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={isSubmitting}>
          Set password and continue
        </Button>
      </form>
    </AuthLayout>
  );
}
