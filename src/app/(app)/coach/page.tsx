import Link from "next/link";
import { Download, Sparkles, Wand2 } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { isAiConfigured } from "@/lib/ai/provider";
import { PageHeader } from "@/components/shell/page-header";
import { MacroCalculator } from "@/components/coach/macro-calculator";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Coach" };

export default async function CoachPage() {
  const user = await requireOnboardedUser();

  const [currentTarget, latestMeasurement] = await Promise.all([
    db.nutritionTarget.findFirst({
      where: { userId: user.id },
      orderBy: { effectiveFrom: "desc" },
    }),
    db.bodyMeasurement.findFirst({
      where: { userId: user.id, weightKg: { not: null } },
      orderBy: { takenAt: "desc" },
    }),
  ]);

  const aiReady = isAiConfigured();

  const tools = [
    {
      href: "/coach/generate",
      icon: Sparkles,
      title: "Generate a recipe",
      description: "From what's in your fridge, a calorie target, or just a mood.",
    },
    {
      href: "/coach/import",
      icon: Download,
      title: "Import a recipe",
      description: "A link from a blog, or a caption pasted from Instagram or TikTok.",
    },
    {
      href: "/coach/improve",
      icon: Wand2,
      title: "Rewrite a recipe",
      description: "More protein, fewer calories, meal-prep, air fryer or Thermomix.",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Coach"
        subtitle="Your targets, and the tools that build recipes around them"
      />

      <div className="grid gap-3 sm:grid-cols-3">
        {tools.map((tool) => (
          <Link key={tool.href} href={tool.href}>
            <Card className="h-full p-4 transition-shadow duration-300 hover:shadow-elevation-medium">
              <div className="mb-3 flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
                <tool.icon className="size-[18px]" />
              </div>
              <CardTitle className="mb-1">{tool.title}</CardTitle>
              <CardDescription>{tool.description}</CardDescription>
            </Card>
          </Link>
        ))}
      </div>

      {!aiReady && (
        <p className="rounded-xl border border-border bg-surface-sunken px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground">
          No AI key is configured, so these run on the built-in fallback: recipe imports from
          websites work fully (they read the page&rsquo;s structured data), generation searches
          your library instead of writing something new, and rewriting is unavailable. Set{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">AI_API_KEY</code> to
          turn all three on.
        </p>
      )}

      <MacroCalculator
        profile={{
          heightCm: user.profile.heightCm,
          weightKg: latestMeasurement?.weightKg ?? user.profile.startWeightKg,
          birthYear: user.profile.birthYear,
          sex: user.profile.sex,
          activityLevel: user.profile.activityLevel,
          goal: user.profile.goal,
          bodyFatPct: latestMeasurement?.bodyFatPct ?? user.profile.currentBodyFatPct,
          targetWeightKg: user.profile.targetWeightKg,
          targetBodyFatPct: user.profile.targetBodyFatPct,
        }}
        currentTarget={
          currentTarget && {
            calories: currentTarget.calories,
            proteinG: currentTarget.proteinG,
            carbsG: currentTarget.carbsG,
            fatG: currentTarget.fatG,
            fiberG: currentTarget.fiberG,
            strategy: currentTarget.strategy,
          }
        }
      />
    </div>
  );
}
