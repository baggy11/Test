import Link from "next/link";
import { CalendarRange, Droplets, Footprints, Flame } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { getPlanRange, getTargetForDate } from "@/server/queries/planner";
import { addDays, startOfWeek, todayPlanDate, toDateKey, weekDates } from "@/lib/dates";
import { sumMacros } from "@/lib/nutrition/macros";
import { estimateStepBurn } from "@/lib/nutrition/energy";
import { PageHeader } from "@/components/shell/page-header";
import { TodayRings } from "@/components/dashboard/today-rings";
import { TodayMeals } from "@/components/dashboard/today-meals";
import { WaterTracker } from "@/components/dashboard/water-tracker";
import { WeekCalories } from "@/components/dashboard/week-calories";
import { StreakStrip } from "@/components/dashboard/streak-strip";
import { StatTile } from "@/components/charts/stat-tile";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Today" };

export default async function TodayPage() {
  const user = await requireOnboardedUser();
  const today = todayPlanDate();
  const weekStart = startOfWeek(today);

  const [todayEntries, weekEntries, target, todayLog, recentLogs, latestWeight] =
    await Promise.all([
      getPlanRange(user.id, today, today),
      getPlanRange(user.id, weekStart, addDays(weekStart, 6)),
      getTargetForDate(user.id, today),
      db.dailyLog.findUnique({ where: { userId_date: { userId: user.id, date: today } } }),
      db.dailyLog.findMany({
        where: { userId: user.id, date: { gte: addDays(today, -29) } },
        orderBy: { date: "asc" },
      }),
      db.bodyMeasurement.findFirst({
        where: { userId: user.id, weightKg: { not: null } },
        orderBy: { takenAt: "desc" },
      }),
    ]);

  const eaten = sumMacros(todayEntries.filter((e) => e.eaten).map((e) => e.macros));
  const planned = sumMacros(todayEntries.map((e) => e.macros));

  const weightKg = latestWeight?.weightKg ?? user.profile.startWeightKg;
  const stepBurn = estimateStepBurn(todayLog?.steps ?? 0, weightKg);

  const streak = computeStreak(recentLogs.map((log) => ({ date: log.date, hit: log.trained })));

  const weekDayKeys = weekDates(weekStart).map(toDateKey);
  const weekByDay = weekDayKeys.map((key) => {
    const dayEntries = weekEntries.filter((e) => e.dateKey === key);
    return {
      key,
      eaten: sumMacros(dayEntries.filter((e) => e.eaten).map((e) => e.macros)),
      planned: sumMacros(dayEntries.map((e) => e.macros)),
    };
  });

  const greeting = getGreeting();

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting}, ${user.name}`}
        subtitle={
          target
            ? `${Math.round(target.calories)} kcal and ${target.proteinG}g protein to hit today`
            : "Set your targets to start tracking"
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/planner">
              <CalendarRange /> Planner
            </Link>
          </Button>
        }
      />

      {target && (
        <TodayRings
          eaten={eaten}
          planned={planned}
          target={{
            calories: target.calories,
            proteinG: target.proteinG,
            carbsG: target.carbsG,
            fatG: target.fatG,
            fiberG: target.fiberG,
          }}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <TodayMeals entries={todayEntries} dateKey={toDateKey(today)} />
          <WeekCalories days={weekByDay} target={target?.calories ?? null} />
        </div>

        <div className="space-y-4">
          <WaterTracker
            dateKey={toDateKey(today)}
            currentMl={todayLog?.waterMl ?? 0}
            goalMl={user.profile.waterGoalMl}
          />

          <div className="grid grid-cols-2 gap-3">
            <StatTile
              label="Steps"
              value={(todayLog?.steps ?? 0).toLocaleString()}
              icon={<Footprints />}
              trend={recentLogs.slice(-12).map((l) => l.steps)}
              delta={{
                value: `${Math.round(((todayLog?.steps ?? 0) / user.profile.stepGoal) * 100)}%`,
                direction: (todayLog?.steps ?? 0) >= user.profile.stepGoal ? "up" : "flat",
                period: "of goal",
              }}
            />
            <StatTile
              label="Activity burn"
              value={Math.round((todayLog?.caloriesBurned ?? 0) + stepBurn).toLocaleString()}
              unit="kcal"
              icon={<Flame />}
              trend={recentLogs.slice(-12).map((l) => l.caloriesBurned)}
            />
            <StatTile
              label="Weight"
              value={weightKg.toFixed(1)}
              unit="kg"
              delta={
                latestWeight
                  ? {
                      value: `${Math.abs(weightKg - user.profile.startWeightKg).toFixed(1)} kg`,
                      direction: weightKg < user.profile.startWeightKg ? "down" : "up",
                      // Whether "up" is good depends on the phase, so it's read
                      // from the goal rather than assumed.
                      upIsGood: user.profile.goal === "LEAN_BULK",
                      period: "since start",
                    }
                  : undefined
              }
            />
            <StatTile
              label="Water"
              value={((todayLog?.waterMl ?? 0) / 1000).toFixed(1)}
              unit="L"
              icon={<Droplets />}
              trend={recentLogs.slice(-12).map((l) => l.waterMl)}
            />
          </div>

          <StreakStrip logs={recentLogs.slice(-28)} streak={streak} />
        </div>
      </div>
    </div>
  );
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) return "Still up";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** Consecutive days ending today (or yesterday, if today isn't logged yet). */
function computeStreak(days: Array<{ date: Date; hit: boolean }>): number {
  const sorted = [...days].sort((a, b) => b.date.getTime() - a.date.getTime());
  let streak = 0;
  for (const day of sorted) {
    if (!day.hit) break;
    streak += 1;
  }
  return streak;
}
