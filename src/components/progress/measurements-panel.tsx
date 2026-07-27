"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { toDateKey, todayPlanDate } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { saveMeasurement } from "@/server/actions/progress";

interface MeasurementRow {
  id: string;
  takenAt: string;
  weightKg: number | null;
  bodyFatPct: number | null;
  chestCm: number | null;
  waistCm: number | null;
  hipsCm: number | null;
  leftArmCm: number | null;
  rightArmCm: number | null;
  thighCm: number | null;
  shoulderCm: number | null;
}

const FIELDS = [
  { key: "weightKg", label: "Weight", unit: "kg", step: "0.1" },
  { key: "bodyFatPct", label: "Body fat", unit: "%", step: "0.1" },
  { key: "chestCm", label: "Chest", unit: "cm", step: "0.5" },
  { key: "waistCm", label: "Waist", unit: "cm", step: "0.5" },
  { key: "hipsCm", label: "Hips", unit: "cm", step: "0.5" },
  { key: "shoulderCm", label: "Shoulders", unit: "cm", step: "0.5" },
  { key: "leftArmCm", label: "Left arm", unit: "cm", step: "0.5" },
  { key: "rightArmCm", label: "Right arm", unit: "cm", step: "0.5" },
  { key: "thighCm", label: "Thigh", unit: "cm", step: "0.5" },
] as const;

export function MeasurementsPanel({ measurements }: { measurements: MeasurementRow[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [date, setDate] = React.useState(toDateKey(todayPlanDate()));

  const rows = [...measurements].reverse();
  const previous = measurements[measurements.length - 1];

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus /> Log measurements
        </Button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[42rem] text-[13px]">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-subtle-foreground">
                Date
              </th>
              {FIELDS.map((field) => (
                <th
                  key={field.key}
                  className="px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-subtle-foreground"
                >
                  {field.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="whitespace-nowrap px-4 py-2.5 font-medium">
                  {new Date(row.takenAt).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "2-digit",
                    timeZone: "UTC",
                  })}
                </td>
                {FIELDS.map((field) => (
                  <td key={field.key} className="px-3 py-2.5 text-right tabular">
                    {row[field.key] != null ? (
                      row[field.key]!.toFixed(1)
                    ) : (
                      <span className="text-subtle-foreground">—</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}

            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={FIELDS.length + 1}
                  className="px-4 py-10 text-center text-muted-foreground"
                >
                  No measurements logged yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Log measurements</DialogTitle>
            <DialogDescription>
              Fill in whatever you measured — blank fields are left alone, not zeroed.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="takenAt">Date</Label>
              <Input
                id="takenAt"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {FIELDS.map((field) => (
                <div key={field.key} className="space-y-1.5">
                  <Label htmlFor={field.key}>
                    {field.label}{" "}
                    <span className="font-normal text-subtle-foreground">({field.unit})</span>
                  </Label>
                  <Input
                    id={field.key}
                    type="number"
                    step={field.step}
                    inputMode="decimal"
                    // Last entry as placeholder: most measurements barely move
                    // week to week, so it's a useful reference while typing.
                    placeholder={previous?.[field.key]?.toFixed(1) ?? "—"}
                    value={values[field.key] ?? ""}
                    onChange={(event) =>
                      setValues((current) => ({ ...current, [field.key]: event.target.value }))
                    }
                  />
                </div>
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                const payload: Record<string, number | string> = { takenAt: date };
                for (const [key, value] of Object.entries(values)) {
                  const parsed = Number(value);
                  if (value !== "" && Number.isFinite(parsed)) payload[key] = parsed;
                }

                const result = await saveMeasurement(payload);
                setSaving(false);

                if (result.error) {
                  toast.error(result.error);
                  return;
                }
                toast.success("Logged");
                setValues({});
                setOpen(false);
                router.refresh();
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
