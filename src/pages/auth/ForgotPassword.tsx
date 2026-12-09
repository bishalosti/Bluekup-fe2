import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertCircle, ArrowLeft, MailCheck } from "lucide-react";
import { toast } from "sonner";
import * as cognito from "@/auth/cognito";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared/Field";
import { AuthLayout } from "./AuthLayout";
import { PasswordInput, PasswordStrength, passwordMeetsPolicy } from "./PasswordInput";

const emailSchema = z.object({ email: z.string().trim().min(1, "Enter your email").email("Enter a valid email address") });

const resetSchema = z
  .object({
    code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from the email"),
    password: z.string().refine(passwordMeetsPolicy, "Password does not meet the requirements"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match" });

/** Cognito flow: email, then code, then new password with strength hint (spec 6.1). */
export default function ForgotPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const emailForm = useForm<z.infer<typeof emailSchema>>({ resolver: zodResolver(emailSchema), defaultValues: { email: params.get("email") ?? "" } });
  const resetForm = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema), defaultValues: { code: "", password: "", confirm: "" } });

  const sendCode = emailForm.handleSubmit(async ({ email: e }) => {
    setError(null);
    try {
      await cognito.forgotPassword(e);
      setEmail(e.trim());
    } catch (err) {
      setError((err as Error).message);
    }
  });

  const reset = resetForm.handleSubmit(async ({ code, password }) => {
    setError(null);
    try {
      await cognito.confirmForgotPassword(email!, code, password);
      toast.success("Password updated. Sign in with your new password.");
      navigate(`/sign-in?email=${encodeURIComponent(email!)}`, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    }
  });

  const back = (
    <Link to="/sign-in" className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline">
      <ArrowLeft className="size-3.5" /> Back to sign in
    </Link>
  );

  const errorBox = error && (
    <div role="alert" className="flex gap-2 rounded-[var(--radius-control)] bg-status-red-bg px-3 py-2.5 text-sm text-status-red-fg">
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      {error}
    </div>
  );

  if (!email) {
    return (
      <AuthLayout title="Reset your password" description="Enter your email and we will send you a 6-digit code." footer={back}>
        <form onSubmit={sendCode} noValidate className="space-y-5">
          {errorBox}
          <Field label="Email" error={emailForm.formState.errors.email?.message}>
            <Input type="email" autoComplete="username" autoFocus className="h-10" {...emailForm.register("email")} />
          </Field>
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={emailForm.formState.isSubmitting}>
            Send code
          </Button>
        </form>
      </AuthLayout>
    );
  }

  const pw = resetForm.watch("password");
  const { errors, isSubmitting } = resetForm.formState;

  return (
    <AuthLayout
      title="Choose a new password"
      description={
        <span className="inline-flex items-start gap-2">
          <MailCheck className="mt-0.5 size-4 shrink-0 text-status-green-fg" />
          <span>
            We sent a code to <span className="font-medium text-foreground">{email}</span>. It can take a minute to arrive.
          </span>
        </span>
      }
      footer={back}
    >
      <form onSubmit={reset} noValidate className="space-y-5">
        {errorBox}
        <Field label="Code" error={errors.code?.message}>
          <Input inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} className="h-10 tabular tracking-[0.3em]" {...resetForm.register("code")} />
        </Field>
        <Field label="New password" error={errors.password?.message}>
          <PasswordInput autoComplete="new-password" className="h-10" {...resetForm.register("password")} />
        </Field>
        <PasswordStrength value={pw} />
        <Field label="Confirm new password" error={errors.confirm?.message}>
          <PasswordInput autoComplete="new-password" className="h-10" {...resetForm.register("confirm")} />
        </Field>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={isSubmitting}>
          Update password
        </Button>
        <button
          type="button"
          className="w-full text-center text-[13px] text-muted-foreground hover:text-foreground"
          onClick={() => {
            setError(null);
            cognito.forgotPassword(email).then(
              () => toast.success("A new code is on its way."),
              (e: Error) => setError(e.message),
            );
          }}
        >
          Did not get it? Send a new code
        </button>
      </form>
    </AuthLayout>
  );
}
