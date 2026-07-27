"use client";

import * as React from "react";
import Image from "next/image";
import { Camera, GitCompareArrows } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface Photo {
  id: string;
  url: string;
  pose: "FRONT" | "SIDE" | "BACK";
  takenAt: string;
  weightKg: number | null;
}

export function ProgressPhotos({ photos }: { photos: Photo[] }) {
  if (photos.length === 0) {
    return (
      <EmptyState
        icon={<Camera />}
        title="No progress photos yet"
        description="Same spot, same light, same time of day. Photos taken a month apart show changes the scale completely misses — especially during a recomp, when weight barely moves."
      />
    );
  }

  return (
    <Tabs defaultValue="compare">
      <TabsList>
        <TabsTrigger value="compare">
          <GitCompareArrows /> Compare
        </TabsTrigger>
        <TabsTrigger value="all">All photos</TabsTrigger>
      </TabsList>

      <TabsContent value="compare">
        <BeforeAfter photos={photos} />
      </TabsContent>

      <TabsContent value="all">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {[...photos].reverse().map((photo) => (
            <figure key={photo.id} className="space-y-1.5">
              <div className="relative aspect-[3/4] overflow-hidden rounded-xl border border-border bg-muted">
                <Image src={photo.url} alt="" fill sizes="25vw" className="object-cover" />
              </div>
              <figcaption className="text-[11.5px] text-muted-foreground">
                {formatDate(photo.takenAt)}
                {photo.weightKg && <span className="tabular"> · {photo.weightKg.toFixed(1)} kg</span>}
              </figcaption>
            </figure>
          ))}
        </div>
      </TabsContent>
    </Tabs>
  );
}

/**
 * Before/after slider.
 *
 * A draggable divider rather than side-by-side images: overlaying the two at
 * the same scale is what makes a small change visible at all. Keyboard
 * accessible via the range input, which is also what carries the pointer drag —
 * one control, no duplicated state.
 */
function BeforeAfter({ photos }: { photos: Photo[] }) {
  const [beforeId, setBeforeId] = React.useState(photos[0]!.id);
  const [afterId, setAfterId] = React.useState(photos[photos.length - 1]!.id);
  const [position, setPosition] = React.useState(50);

  const before = photos.find((p) => p.id === beforeId) ?? photos[0]!;
  const after = photos.find((p) => p.id === afterId) ?? photos[photos.length - 1]!;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-subtle-foreground">
            Before
          </label>
          <Select value={beforeId} onValueChange={setBeforeId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {photos.map((photo) => (
                <SelectItem key={photo.id} value={photo.id}>
                  {formatDate(photo.takenAt)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-subtle-foreground">
            After
          </label>
          <Select value={afterId} onValueChange={setAfterId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {photos.map((photo) => (
                <SelectItem key={photo.id} value={photo.id}>
                  {formatDate(photo.takenAt)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="relative mx-auto aspect-[3/4] w-full max-w-md select-none overflow-hidden rounded-2xl border border-border bg-muted">
        <Image src={after.url} alt="After" fill sizes="(min-width: 640px) 28rem, 100vw" className="object-cover" />

        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          <Image src={before.url} alt="Before" fill sizes="(min-width: 640px) 28rem, 100vw" className="object-cover" />
        </div>

        <div
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-elevation-medium"
          style={{ left: `${position}%` }}
        >
          <span className="absolute left-1/2 top-1/2 flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[oklch(0.3_0.01_65)] shadow-elevation-high">
            <GitCompareArrows className="size-4" />
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={100}
          value={position}
          onChange={(event) => setPosition(Number(event.target.value))}
          aria-label="Reveal before or after"
          className="absolute inset-0 size-full cursor-ew-resize opacity-0"
        />

        <Caption className="left-3" photo={before} label="Before" />
        <Caption className="right-3" photo={after} label="After" />
      </div>
    </div>
  );
}

function Caption({
  photo,
  label,
  className,
}: {
  photo: Photo;
  label: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "pointer-events-none absolute bottom-3 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-white",
        "bg-[oklch(0.2_0.01_65_/_0.55)] backdrop-blur-sm",
        className,
      )}
    >
      <span className="opacity-70">{label} · </span>
      {formatDate(photo.takenAt)}
      {photo.weightKg && <span className="tabular"> · {photo.weightKg.toFixed(1)} kg</span>}
    </div>
  );
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
}
