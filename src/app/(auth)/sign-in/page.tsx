import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <div className="animate-fade-up">
      <div className="mb-7 space-y-1.5 text-center">
        <h1 className="font-serif-display text-3xl tracking-display">Welcome back</h1>
        <p className="text-[13.5px] text-muted-foreground">
          Pick up where you left off.
        </p>
      </div>

      <AuthForm mode="sign-in" />

      <p className="mt-6 text-center text-[13px] text-muted-foreground">
        New here?{" "}
        <Link href="/sign-up" className="font-medium text-foreground underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
