"use client";

import * as React from "react";
import { Bell, BellOff } from "lucide-react";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { toggleReminder } from "@/server/actions/reminders";

interface Reminder {
  id: string;
  kind: string;
  label: string;
  timeOfDay: string;
  daysOfWeek: number[];
  enabled: boolean;
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * Reminder preferences.
 *
 * The schedule model and the UI are real; **delivery is not built**. Web push
 * needs VAPID keys, a push service and a service-worker push handler, and
 * shipping a toggle that silently does nothing would be worse than saying so.
 * The banner below is deliberate honesty rather than a placeholder.
 */
export function RemindersPanel({ reminders }: { reminders: Reminder[] }) {
  const [local, setLocal] = React.useState(reminders);
  const [permission, setPermission] = React.useState<NotificationPermission | "unsupported">(
    "default",
  );

  React.useEffect(() => {
    setPermission(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  }, []);

  return (
    <Card className="p-5">
      <CardTitle className="mb-1">Reminders</CardTitle>
      <CardDescription className="mb-4">
        When you&rsquo;d like a nudge about meals, water and the weekly shop.
      </CardDescription>

      <ul className="divide-y divide-border/60">
        {local.map((reminder) => (
          <li key={reminder.id} className="flex items-center gap-3 py-3">
            <span className="text-muted-foreground">
              {reminder.enabled ? <Bell className="size-4" /> : <BellOff className="size-4" />}
            </span>

            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-medium">{reminder.label}</p>
              <p className="text-[11.5px] text-subtle-foreground tabular">
                {reminder.timeOfDay}
                {reminder.daysOfWeek.length > 0 &&
                  ` · ${reminder.daysOfWeek.map((d) => DAY_NAMES[d]).join(", ")}`}
                {reminder.daysOfWeek.length === 0 && " · every day"}
              </p>
            </div>

            <Switch
              checked={reminder.enabled}
              onCheckedChange={async (checked) => {
                setLocal((current) =>
                  current.map((r) => (r.id === reminder.id ? { ...r, enabled: checked } : r)),
                );
                await toggleReminder(reminder.id, checked);
              }}
            />
          </li>
        ))}
      </ul>

      <div className="mt-4 rounded-xl bg-surface-sunken p-3.5 text-[12px] leading-relaxed text-muted-foreground">
        <p>
          <strong className="text-foreground">Delivery isn&rsquo;t wired up yet.</strong> These
          preferences are saved and the schedule is modelled, but actually sending notifications
          needs a push service and platform keys, which aren&rsquo;t part of this build. Your
          settings will apply as soon as that&rsquo;s connected.
        </p>
        {permission === "default" && (
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => void Notification.requestPermission().then(setPermission)}
          >
            Allow notifications anyway
          </Button>
        )}
        {permission === "granted" && (
          <p className="mt-2 text-[var(--success)]">Browser permission granted.</p>
        )}
      </div>
    </Card>
  );
}
