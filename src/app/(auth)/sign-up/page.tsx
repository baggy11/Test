import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata = { title: "Create your account" };

export default function SignUpPage() {
  return (
    <div className="animate-fade-up">
      <div className="mb-7 space-y-1.5 text-center">
        <h1 className="font-serif-display text-3xl tracking-display">Create your account</h1>
        <p className="text-[13.5px] text-muted-foreground">
          Two minutes of setup, then straight to the food.
        </p>
      </div>

      <AuthForm mode="sign-up" />

      <p className="mt-6 text-center text-[13px] text-muted-foreground">
        Already have an account?{" "}
        <Link href="/sign-in" className="font-medium text-foreground underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
