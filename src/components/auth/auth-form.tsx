"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signIn, signUp, type ActionState } from "@/server/actions/auth";

function SubmitButton({ label }: { label: string }) {
  // useFormStatus must live in a child of the <form>, which is why this is its
  // own component rather than a flag on the parent.
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="w-full" disabled={pending}>
      {pending && <Loader2 className="animate-spin" />}
      {pending ? "One moment…" : label}
    </Button>
  );
}

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const isSignUp = mode === "sign-up";
  const [state, formAction] = useActionState<ActionState, FormData>(
    isSignUp ? signUp : signIn,
    {},
  );

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <div className="flex items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/8 px-3.5 py-3 text-[13px] text-destructive">
          <AlertCircle className="mt-px size-4 shrink-0" />
          <span>{state.error}</span>
        </div>
      )}

      {isSignUp && (
        <Field
          id="name"
          label="Your name"
          type="text"
          autoComplete="name"
          placeholder="Alex"
          error={state.fieldErrors?.name}
        />
      )}

      <Field
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        error={state.fieldErrors?.email}
      />

      <Field
        id="password"
        label="Password"
        type="password"
        autoComplete={isSignUp ? "new-password" : "current-password"}
        placeholder={isSignUp ? "At least 8 characters" : "••••••••"}
        error={state.fieldErrors?.password}
      />

      <SubmitButton label={isSignUp ? "Create account" : "Sign in"} />
    </form>
  );
}

function Field({
  id,
  label,
  error,
  ...props
}: React.ComponentProps<typeof Input> & { id: string; label: string; error?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={id}
        required
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={error ? "border-destructive" : undefined}
        {...props}
      />
      {error && (
        <p id={`${id}-error`} className="text-[12px] text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
