import { Flame } from "lucide-react";
import { cn, pluralise } from "@/lib/utils";
import { Hint } from "@/components/ui/tooltip";

/**
 * Training consistency as a calm calendar rather than a trophy.
 *
 * The brief was explicit about avoiding gamified fitness-app aesthetics, so
 * this is a contribution-graph-style strip: factual, glanceable, and it doesn't
 * shout at you for missing a day.
 */
export function StreakStrip({
  logs,
  streak,
}: {
  logs: Array<{ date: Date; trained: boolean; steps: number }>;
  streak: number;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[13.5px] font-medium">Training</h2>
        <span className="inline-flex items-center gap-1.5 text-[12.5px]">
          <Flame className="size-3.5 text-primary" />
          <span className="font-medium tabular">{streak}</span>
          <span className="text-muted-foreground">day {pluralise(streak, "streak", "streak")}</span>
        </span>
      </div>

      <div className="flex flex-wrap gap-1">
        {logs.map((log) => (
          <Hint
            key={log.date.toISOString()}
            label={
              <span>
                {log.date.toLocaleDateString("en-GB", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  timeZone: "UTC",
                })}
                {" — "}
                {log.trained ? "trained" : "rest"}
                {log.steps > 0 && `, ${log.steps.toLocaleString()} steps`}
              </span>
            }
          >
            <span
              className={cn(
                "size-4 rounded-[4px] transition-colors",
                log.trained
                  ? "bg-[color-mix(in_oklch,var(--primary)_85%,transparent)]"
                  : "bg-surface-sunken",
              )}
            />
          </Hint>
        ))}
      </div>

      <p className="mt-2.5 text-[11px] text-subtle-foreground">Last 28 days</p>
    </section>
  );
}
