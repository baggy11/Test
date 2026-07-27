"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Minus, Plus, X } from "lucide-react";
import { cn, formatQuantity } from "@/lib/utils";
import { AISLE_LABELS, type AisleCategory } from "@/lib/units/merge";
import { formatUnit, UNITS, type Unit } from "@/lib/units";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { addPantryItem, removePantryItem, updatePantryQuantity } from "@/server/actions/pantry";

interface PantryItemView {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  category: AisleCategory;
  location: string | null;
  expiresAt: Date | null;
}

const COMMON_UNITS: Unit[] = ["GRAM", "KILOGRAM", "MILLILITRE", "LITRE", "PIECE", "CAN"];

export function PantryView({
  groups,
}: {
  groups: Array<{ category: AisleCategory; label: string; items: PantryItemView[] }>;
}) {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [quantity, setQuantity] = React.useState("500");
  const [unit, setUnit] = React.useState<Unit>("GRAM");

  return (
    <div className="space-y-4">
      <form
        className="flex flex-wrap gap-2 rounded-2xl border border-border bg-card p-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const parsedQuantity = Number(quantity);
          if (!name.trim() || !Number.isFinite(parsedQuantity)) return;

          const result = await addPantryItem({
            name,
            quantity: parsedQuantity,
            unit,
          });

          if (result.error) {
            toast.error(result.error);
            return;
          }

          toast.success(
            result.matched
              ? "Added — matched to a known ingredient, so it'll offset your lists."
              : "Added. It isn't in the food database, so it won't offset shopping lists.",
          );
          setName("");
          router.refresh();
        }}
      >
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Add an ingredient…"
          className="min-w-40 flex-1"
        />
        <Input
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
          type="number"
          min="0"
          step="any"
          className="w-24"
          aria-label="Quantity"
        />
        <Select value={unit} onValueChange={(value) => setUnit(value as Unit)}>
          <SelectTrigger className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COMMON_UNITS.map((option) => (
              <SelectItem key={option} value={option}>
                {UNITS[option].short || "each"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="submit" size="icon" aria-label="Add to pantry">
          <Plus />
        </Button>
      </form>

      {groups.map((group) => (
        <section key={group.category} className="rounded-2xl border border-border bg-card">
          <h2 className="border-b border-border px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-subtle-foreground">
            {AISLE_LABELS[group.category]}
          </h2>

          <ul className="divide-y divide-border/60">
            {group.items.map((item) => (
              <PantryRow key={item.id} item={item} onChanged={() => router.refresh()} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function PantryRow({ item, onChanged }: { item: PantryItemView; onChanged: () => void }) {
  const [quantity, setQuantity] = React.useState(item.quantity);

  // Step size follows the unit — nudging rice by 1g is useless, nudging eggs
  // by 100 is absurd.
  const step = UNITS[item.unit as Unit].kind === "count" ? 1 : quantity >= 500 ? 100 : 50;

  const commit = async (next: number) => {
    setQuantity(next);
    await updatePantryQuantity(item.id, next);
    if (next <= 0) onChanged();
  };

  return (
    <li className="group flex items-center gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px]">{item.name}</p>
        {item.location && (
          <p className="text-[11px] text-subtle-foreground">{item.location}</p>
        )}
      </div>

      <div className="flex items-center gap-1 rounded-lg border border-border p-0.5">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => void commit(Math.max(0, quantity - step))}
          aria-label={`Less ${item.name}`}
        >
          <Minus />
        </Button>
        <span className="min-w-16 text-center text-[12.5px] font-medium tabular">
          {formatQuantity(quantity)} {formatUnit(item.unit as Unit, quantity)}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => void commit(quantity + step)}
          aria-label={`More ${item.name}`}
        >
          <Plus />
        </Button>
      </div>

      <button
        type="button"
        onClick={async () => {
          await removePantryItem(item.id);
          onChanged();
        }}
        className={cn(
          "rounded p-1 text-subtle-foreground opacity-0 transition-opacity",
          "hover:text-destructive group-hover:opacity-100 focus:opacity-100",
        )}
        aria-label={`Remove ${item.name}`}
      >
        <X className="size-3.5" />
      </button>
    </li>
  );
}
