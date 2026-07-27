import Link from "next/link";
import {
  ArrowRight,
  CalendarRange,
  ChefHat,
  ShoppingBasket,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-provider";
import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";

const PILLARS = [
  {
    icon: ChefHat,
    title: "A cookbook, not a database",
    body: "Big photography, editorial collections, and search that understands ingredients, macros and how long you actually have.",
  },
  {
    icon: CalendarRange,
    title: "Plan first, count second",
    body: "Drag meals onto a week. Calories, protein, carbs, fat and fibre add themselves up — you never type a macro.",
  },
  {
    icon: ShoppingBasket,
    title: "The list writes itself",
    body: "Grams, pounds and “two chicken breasts” merge into one line, grouped by aisle, minus whatever's already in your pantry.",
  },
  {
    icon: TrendingUp,
    title: "Progress you can read",
    body: "Weight, measurements and photos in one calm view. Targets that move with you instead of rewriting your history.",
  },
];

export default async function LandingPage() {
  const session = await getSession();
  if (session) redirect("/today");

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-border/60 glass">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
          <Link href="/" className="font-serif-display text-lg tracking-display">
            Mise
          </Link>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <Button asChild variant="ghost" size="sm">
              <Link href="/sign-in">Sign in</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/sign-up">Get started</Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden px-5 pb-20 pt-16 sm:pt-24">
          {/* A single soft bloom behind the headline. One gradient, low chroma —
              enough to stop the page feeling flat, quiet enough not to shout. */}
          <div
            className="pointer-events-none absolute left-1/2 top-0 -z-10 size-[720px] -translate-x-1/2 -translate-y-1/3 rounded-full opacity-[0.5] blur-3xl"
            style={{
              background:
                "radial-gradient(circle, color-mix(in oklch, var(--primary) 24%, transparent), transparent 68%)",
            }}
            aria-hidden
          />

          <div className="mx-auto max-w-3xl text-center">
            <p className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-[12px] text-muted-foreground">
              <Sparkles className="size-3.5 text-primary" />
              Built around what you actually like eating
            </p>

            <h1 className="font-serif-display text-[clamp(2.5rem,7vw,4.25rem)] leading-[1.04] tracking-display text-balance">
              Your cookbook, planner
              <br className="hidden sm:block" /> and coach — in one place.
            </h1>

            <p className="mx-auto mt-6 max-w-xl text-pretty text-[17px] leading-relaxed text-muted-foreground">
              Mise turns the food you want to eat into a week that adds up. Plan meals,
              generate the shopping list, and watch the macros take care of themselves.
            </p>

            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button asChild size="lg" className="w-full sm:w-auto">
                <Link href="/sign-up">
                  Start cooking <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
                <Link href="/sign-in">I already have an account</Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-5 pb-24">
          <div className="grid gap-4 sm:grid-cols-2">
            {PILLARS.map((pillar) => (
              <div
                key={pillar.title}
                className="rounded-2xl border border-border bg-card p-6 transition-shadow duration-300 hover:shadow-elevation-medium"
              >
                <div className="mb-4 flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
                  <pillar.icon className="size-[18px]" />
                </div>
                <h2 className="mb-1.5 text-[15px] font-semibold tracking-[-0.01em]">
                  {pillar.title}
                </h2>
                <p className="text-pretty text-[13.5px] leading-relaxed text-muted-foreground">
                  {pillar.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border px-5 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 text-[12.5px] text-subtle-foreground sm:flex-row">
          <span className="font-serif-display text-sm text-muted-foreground">Mise</span>
          <span>Everything in its place.</span>
        </div>
      </footer>
    </div>
  );
}
