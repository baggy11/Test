import { requireOnboardedUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { round } from "@/lib/utils";
import { PageHeader } from "@/components/shell/page-header";
import { LineChart } from "@/components/charts/line-chart";
import { StatTile } from "@/components/charts/stat-tile";
import { MeasurementsPanel } from "@/components/progress/measurements-panel";
import { ProgressPhotos } from "@/components/progress/progress-photos";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const metadata = { title: "Progress" };

export default async function ProgressPage() {
  const user = await requireOnboardedUser();

  const [measurements, photos] = await Promise.all([
    db.bodyMeasurement.findMany({
      where: { userId: user.id },
      orderBy: { takenAt: "asc" },
      take: 120,
    }),
    db.progressPhoto.findMany({
      where: { userId: user.id },
      orderBy: { takenAt: "asc" },
    }),
  ]);

  const withWeight = measurements.filter((m) => m.weightKg !== null);
  const latest = measurements[measurements.length - 1];
  const first = measurements[0];

  const weightSeries = measurements.map((m) => ({
    label: m.takenAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
    value: m.weightKg,
  }));

  const bodyFatSeries = measurements.map((m) => ({
    label: m.takenAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
    value: m.bodyFatPct,
  }));

  const waistSeries = measurements.map((m) => ({
    label: m.takenAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
    value: m.waistCm,
  }));

  const delta = (
    key: "weightKg" | "bodyFatPct" | "waistCm" | "chestCm",
  ): { value: string; direction: "up" | "down" | "flat" } | undefined => {
    const a = first?.[key];
    const b = latest?.[key];
    if (a == null || b == null) return undefined;
    const diff = b - a;
    return {
      value: `${Math.abs(round(diff, 1))}${key === "bodyFatPct" ? "%" : key === "weightKg" ? " kg" : " cm"}`,
      direction: diff > 0.05 ? "up" : diff < -0.05 ? "down" : "flat",
    };
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Progress"
        subtitle={
          measurements.length > 1
            ? `${measurements.length} check-ins since ${first?.takenAt.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}`
            : "Log your first measurements to start tracking"
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Weight"
          value={latest?.weightKg?.toFixed(1) ?? "—"}
          unit="kg"
          trend={withWeight.slice(-12).map((m) => m.weightKg!)}
          delta={
            delta("weightKg") && {
              ...delta("weightKg")!,
              upIsGood: user.profile.goal === "LEAN_BULK",
              period: "total",
            }
          }
        />
        <StatTile
          label="Body fat"
          value={latest?.bodyFatPct?.toFixed(1) ?? "—"}
          unit="%"
          trend={measurements.filter((m) => m.bodyFatPct).slice(-12).map((m) => m.bodyFatPct!)}
          delta={delta("bodyFatPct") && { ...delta("bodyFatPct")!, upIsGood: false, period: "total" }}
        />
        <StatTile
          label="Waist"
          value={latest?.waistCm?.toFixed(1) ?? "—"}
          unit="cm"
          trend={measurements.filter((m) => m.waistCm).slice(-12).map((m) => m.waistCm!)}
          delta={delta("waistCm") && { ...delta("waistCm")!, upIsGood: false, period: "total" }}
        />
        <StatTile
          label="Chest"
          value={latest?.chestCm?.toFixed(1) ?? "—"}
          unit="cm"
          trend={measurements.filter((m) => m.chestCm).slice(-12).map((m) => m.chestCm!)}
          delta={delta("chestCm") && { ...delta("chestCm")!, upIsGood: true, period: "total" }}
        />
      </div>

      <Tabs defaultValue="charts">
        <TabsList>
          <TabsTrigger value="charts">Charts</TabsTrigger>
          <TabsTrigger value="measurements">Measurements</TabsTrigger>
          <TabsTrigger value="photos">Photos</TabsTrigger>
        </TabsList>

        <TabsContent value="charts" className="space-y-4">
          <ChartCard
            title="Weight"
            subtitle={
              user.profile.targetWeightKg
                ? `Target ${user.profile.targetWeightKg} kg`
                : undefined
            }
          >
            <LineChart
              data={weightSeries}
              goal={user.profile.targetWeightKg ?? undefined}
              goalLabel={user.profile.targetWeightKg ? "target" : undefined}
              format={{ unit: "kg", decimals: 1 }}
              ariaLabel="Body weight over time"
              height={200}
            />
          </ChartCard>

          <div className="grid gap-4 md:grid-cols-2">
            <ChartCard
              title="Body fat"
              subtitle={
                user.profile.targetBodyFatPct
                  ? `Target ${user.profile.targetBodyFatPct}%`
                  : undefined
              }
            >
              <LineChart
                data={bodyFatSeries}
                color="var(--macro-protein)"
                goal={user.profile.targetBodyFatPct ?? undefined}
                goalLabel={user.profile.targetBodyFatPct ? "target" : undefined}
                format={{ unit: "%", decimals: 1 }}
                ariaLabel="Body fat percentage over time"
                height={160}
              />
            </ChartCard>

            <ChartCard title="Waist" subtitle="The measurement that tracks belly fat best">
              <LineChart
                data={waistSeries}
                color="var(--macro-fiber)"
                format={{ unit: "cm", decimals: 1 }}
                ariaLabel="Waist measurement over time"
                height={160}
              />
            </ChartCard>
          </div>
        </TabsContent>

        <TabsContent value="measurements">
          <MeasurementsPanel
            measurements={measurements.map((m) => ({
              id: m.id,
              takenAt: m.takenAt.toISOString(),
              weightKg: m.weightKg,
              bodyFatPct: m.bodyFatPct,
              chestCm: m.chestCm,
              waistCm: m.waistCm,
              hipsCm: m.hipsCm,
              leftArmCm: m.leftArmCm,
              rightArmCm: m.rightArmCm,
              thighCm: m.thighCm,
              shoulderCm: m.shoulderCm,
            }))}
          />
        </TabsContent>

        <TabsContent value="photos">
          <ProgressPhotos
            photos={photos.map((p) => ({
              id: p.id,
              url: p.url,
              pose: p.pose,
              takenAt: p.takenAt.toISOString(),
              weightKg: p.weightKg,
            }))}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="mb-4">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h2>
        {subtitle && <p className="text-[12px] text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}
