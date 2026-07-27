import { requireOnboardedUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { isAiConfigured } from "@/lib/ai/provider";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RemindersPanel } from "@/components/settings/reminders-panel";
import { SignOutButton } from "@/components/settings/sign-out-button";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireOnboardedUser();

  const reminders = await db.reminder.findMany({
    where: { userId: user.id },
    orderBy: { timeOfDay: "asc" },
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Settings" subtitle={user.email} />

      <Card className="p-5">
        <CardTitle className="mb-3">Food preferences</CardTitle>
        <dl className="space-y-3 text-[13px]">
          <Row label="Never suggest">
            {user.profile.dislikedIngredients.length > 0 ? (
              <span className="flex flex-wrap gap-1">
                {user.profile.dislikedIngredients.map((item) => (
                  <Badge key={item} variant="outline" className="capitalize">
                    {item}
                  </Badge>
                ))}
              </span>
            ) : (
              <span className="text-subtle-foreground">Nothing excluded</span>
            )}
          </Row>

          {user.profile.allowedExceptions.length > 0 && (
            <Row label="Except">
              <span className="flex flex-wrap gap-1">
                {user.profile.allowedExceptions.map((item) => (
                  <Badge key={item} variant="success" className="capitalize">
                    {item}
                  </Badge>
                ))}
              </span>
            </Row>
          )}

          <Row label="Cuisines">
            <span className="flex flex-wrap gap-1">
              {user.profile.preferredCuisines.map((item) => (
                <Badge key={item} variant="soft">
                  {item}
                </Badge>
              ))}
            </span>
          </Row>

          <Row label="Equipment">
            <span className="flex flex-wrap gap-1">
              {user.profile.preferredEquipment.map((item) => (
                <Badge key={item} variant="soft" className="capitalize">
                  {item.replace("-", " ")}
                </Badge>
              ))}
            </span>
          </Row>
        </dl>
        <CardDescription className="mt-4">
          Preferences are applied at the database level, so they hold across search, the planner
          and every AI tool — not just the recipe list.
        </CardDescription>
      </Card>

      <RemindersPanel
        reminders={reminders.map((reminder) => ({
          id: reminder.id,
          kind: reminder.kind,
          label: reminder.label,
          timeOfDay: reminder.timeOfDay,
          daysOfWeek: reminder.daysOfWeek,
          enabled: reminder.enabled,
        }))}
      />

      <Card className="p-5">
        <CardTitle className="mb-2">AI features</CardTitle>
        <div className="flex items-center gap-2">
          <Badge variant={isAiConfigured() ? "success" : "outline"}>
            {isAiConfigured() ? "Connected" : "Not configured"}
          </Badge>
          <span className="text-[12.5px] text-muted-foreground">
            {isAiConfigured()
              ? `Using ${process.env.AI_MODEL ?? "the configured model"}.`
              : "Running on the built-in fallback."}
          </span>
        </div>
        <CardDescription className="mt-3">
          Set <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">AI_API_KEY</code>,{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">AI_BASE_URL</code> and{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">AI_MODEL</code> to use
          any OpenAI-compatible provider.
        </CardDescription>
      </Card>

      <Card className="p-5">
        <CardTitle className="mb-2">Account</CardTitle>
        <CardDescription className="mb-4">
          Signing out ends this session everywhere it was used on this device.
        </CardDescription>
        <SignOutButton />
      </Card>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}
