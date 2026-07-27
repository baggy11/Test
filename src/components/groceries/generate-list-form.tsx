"use client";

import * as React from "react";
import { toast } from "sonner";
import { CalendarRange, Loader2, Refrigerator, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { generateShoppingList } from "@/server/actions/groceries";

export function GenerateListForm({
  fromKey,
  toKey,
  plannedCount,
  pantryCount,
}: {
  fromKey: string;
  toKey: string;
  plannedCount: number;
  pantryCount: number;
}) {
  const [from, setFrom] = React.useState(fromKey);
  const [to, setTo] = React.useState(toKey);
  const [usePantry, setUsePantry] = React.useState(true);
  const [includeOptional, setIncludeOptional] = React.useState(false);
  const [pending, setPending] = React.useState(false);

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
            <CalendarRange className="size-[18px]" />
          </span>
          <div>
            <p className="text-[14px] font-medium">Date range</p>
            <p className="text-[12px] text-muted-foreground">
              {plannedCount} planned {plannedCount === 1 ? "meal" : "meals"} in this range
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="from">From</Label>
            <Input id="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="to">To</Label>
            <Input id="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
      </Card>

      <Card className="divide-y divide-border p-0">
        <ToggleRow
          icon={<Refrigerator className="size-[18px]" />}
          title="Subtract what's in the pantry"
          description={
            pantryCount > 0
              ? `${pantryCount} items tracked. Anything you already have enough of gets ticked off for you.`
              : "Your pantry is empty, so this won't change anything yet."
          }
          checked={usePantry}
          onChange={setUsePantry}
        />
        <ToggleRow
          icon={<Sparkles className="size-[18px]" />}
          title="Include optional ingredients"
          description="Garnishes and the “if you want it” extras. Off by default."
          checked={includeOptional}
          onChange={setIncludeOptional}
        />
      </Card>

      <Button
        size="lg"
        className="w-full"
        disabled={pending || plannedCount === 0}
        onClick={async () => {
          setPending(true);
          // A redirect inside the action throws a control-flow signal that must
          // not be swallowed, so only a returned `error` is handled here.
          const result = await generateShoppingList(from, to, { usePantry, includeOptional });
          setPending(false);
          if (result?.error) toast.error(result.error);
        }}
      >
        {pending && <Loader2 className="animate-spin" />}
        {pending ? "Merging ingredients…" : "Generate list"}
      </Button>

      {plannedCount === 0 && (
        <p className="text-center text-[12.5px] text-muted-foreground">
          Nothing is planned in this range yet — add some meals in the planner first.
        </p>
      )}
    </div>
  );
}

function ToggleRow({
  icon,
  title,
  description,
  checked,
  onChange,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 p-4">
      <span className="mt-0.5 text-muted-foreground">{icon}</span>
      <span className="flex-1">
        <span className="block text-[13.5px] font-medium">{title}</span>
        <span className="block text-[12px] leading-relaxed text-muted-foreground">
          {description}
        </span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}
